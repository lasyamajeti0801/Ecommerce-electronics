import logging
import time
from collections import deque
from threading import Lock

logger = logging.getLogger('electronova.monitoring')

_LOCK = Lock()
_METRICS = {
    'total_requests': 0,
    'error_5xx_count': 0,
    'error_4xx_count': 0,
    'recent_latencies_ms': deque(maxlen=200),
    'recent_errors': deque(maxlen=25),
}


def get_runtime_metrics() -> dict:
    with _LOCK:
        latencies = list(_METRICS['recent_latencies_ms'])
        avg_ms = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
        p95_ms = round(sorted(latencies)[int(len(latencies) * 0.95)], 2) if latencies else 0.0
        return {
            'total_requests': _METRICS['total_requests'],
            'error_4xx_count': _METRICS['error_4xx_count'],
            'error_5xx_count': _METRICS['error_5xx_count'],
            'avg_latency_ms': avg_ms,
            'p95_latency_ms': p95_ms,
            'recent_errors': list(_METRICS['recent_errors']),
        }


class ApplicationMonitoringMiddleware:
    """Record request latencies and error counts for runtime observability."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = time.perf_counter()
        response = self.get_response(request)
        elapsed_ms = (time.perf_counter() - start) * 1000.0

        with _LOCK:
            _METRICS['total_requests'] += 1
            _METRICS['recent_latencies_ms'].append(elapsed_ms)
            if response.status_code >= 500:
                _METRICS['error_5xx_count'] += 1
                _METRICS['recent_errors'].append({
                    'path': request.path,
                    'method': request.method,
                    'status': response.status_code,
                })
                logger.error('HTTP %s on %s %s (%.1fms)', response.status_code, request.method, request.path, elapsed_ms)
            elif response.status_code >= 400:
                _METRICS['error_4xx_count'] += 1

        response['X-Response-Time-ms'] = f'{elapsed_ms:.1f}'
        return response
