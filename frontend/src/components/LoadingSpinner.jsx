import { motion } from 'framer-motion';

export function LoadingSpinner({ label = 'Loading ElectroNova...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <div className="relative w-12 h-12">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
          className="w-12 h-12 rounded-full border-2 border-purple-electric/20 border-t-purple-electric"
        />
        <div className="absolute inset-2 rounded-full bg-purple-electric/15 animate-pulse" />
      </div>
      <p className="text-sm text-silver-400 tracking-wide">{label}</p>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="glass-card p-4 animate-pulse space-y-4">
      <div className="aspect-square rounded-xl bg-obsidian-800" />
      <div className="h-3 w-20 bg-obsidian-800 rounded" />
      <div className="h-5 w-3/4 bg-obsidian-800 rounded" />
      <div className="flex justify-between items-center pt-2">
        <div className="h-6 w-24 bg-obsidian-800 rounded" />
        <div className="h-9 w-24 bg-obsidian-800 rounded-xl" />
      </div>
    </div>
  );
}
