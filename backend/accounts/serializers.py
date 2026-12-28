from django.contrib.auth import authenticate, password_validation
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Address, ContactMessage, CustomerProfile, NewsletterSubscriber, User


class CustomerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerProfile
        fields = ['phone', 'date_of_birth', 'newsletter_subscribed']


class UserSerializer(serializers.ModelSerializer):
    profile = CustomerProfileSerializer(read_only=True)
    is_store_owner = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'username',
            'first_name',
            'last_name',
            'is_owner',
            'is_staff',
            'is_store_owner',
            'profile',
            'created_at',
        ]
        read_only_fields = ['id', 'email', 'is_owner', 'is_staff', 'is_store_owner', 'created_at']


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=20)
    referral_code = serializers.CharField(required=False, allow_blank=True, max_length=24)

    class Meta:
        model = User
        fields = ['email', 'username', 'first_name', 'last_name', 'phone', 'referral_code', 'password', 'confirm_password']

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return normalized

    def validate_username(self, value):
        normalized = value.strip()
        if User.objects.filter(username__iexact=normalized).exists():
            raise serializers.ValidationError('This username is already taken.')
        return normalized

    def validate(self, attrs):
        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        password_validation.validate_password(attrs['password'])
        return attrs

    def create(self, validated_data):
        phone = validated_data.pop('phone', '')
        referral_code_str = (validated_data.pop('referral_code', '') or '').strip().upper()
        validated_data.pop('confirm_password')
        password = validated_data.pop('password')
        user = User.objects.create_user(password=password, **validated_data)
        CustomerProfile.objects.create(user=user, phone=phone)

        from engagement.models import LoyaltyAccount, LoyaltyTransaction, Notification, Referral, ReferralCode
        new_loyalty, _ = LoyaltyAccount.objects.get_or_create(user=user)
        ReferralCode.objects.get_or_create(user=user)

        if referral_code_str:
            ref_obj = ReferralCode.objects.filter(code=referral_code_str).select_related('user').first()
            if ref_obj and ref_obj.user_id != user.id:
                Referral.objects.create(referrer=ref_obj.user, referred_user=user, bonus_points=250)
                ref_loyalty, _ = LoyaltyAccount.objects.get_or_create(user=ref_obj.user)
                ref_loyalty.points_balance += 250
                ref_loyalty.lifetime_earned += 250
                ref_loyalty.save()
                LoyaltyTransaction.objects.create(
                    account=ref_loyalty,
                    points_delta=250,
                    tx_type=LoyaltyTransaction.TYPE_REFERRAL_BONUS,
                    reference=user.email,
                    note=f'Referral bonus for inviting {user.email}',
                )
                new_loyalty.points_balance += 150
                new_loyalty.lifetime_earned += 150
                new_loyalty.save()
                LoyaltyTransaction.objects.create(
                    account=new_loyalty,
                    points_delta=150,
                    tx_type=LoyaltyTransaction.TYPE_REFERRAL_BONUS,
                    reference=referral_code_str,
                    note=f'Welcome bonus via referral {referral_code_str}',
                )
                Notification.objects.create(
                    user=ref_obj.user,
                    title='Referral Bonus Credited!',
                    message=f'You earned 250 ElectroNova loyalty points because {user.email} joined with your code.',
                    category='LOYALTY',
                    link='/dashboard',
                )
        return user


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    username_field = User.EMAIL_FIELD

    def validate(self, attrs):
        email = attrs.get('email', '').strip().lower()
        password = attrs.get('password', '')
        user = authenticate(request=self.context.get('request'), username=email, password=password)
        if not user:
            raise serializers.ValidationError({'detail': 'Invalid email or password.'})
        if not user.is_active:
            raise serializers.ValidationError({'detail': 'This account is inactive.'})

        refresh = self.get_token(user)
        return {
            'refresh': str(refresh),
            'access': str(refresh.access_token),
            'user': UserSerializer(user).data,
        }


class ProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    username = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    newsletter_subscribed = serializers.BooleanField(required=False)

    def validate_username(self, value):
        user = self.context['request'].user
        if User.objects.filter(username__iexact=value.strip()).exclude(pk=user.pk).exists():
            raise serializers.ValidationError('This username is already taken.')
        return value.strip()

    def update(self, instance, validated_data):
        profile, _ = CustomerProfile.objects.get_or_create(user=instance)
        for field in ('first_name', 'last_name', 'username'):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        instance.save()

        for field in ('phone', 'date_of_birth', 'newsletter_subscribed'):
            if field in validated_data:
                setattr(profile, field, validated_data[field])
        profile.save()
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True, write_only=True)
    new_password = serializers.CharField(required=True, write_only=True, min_length=8)
    confirm_password = serializers.CharField(required=True, write_only=True, min_length=8)

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'New passwords do not match.'})
        password_validation.validate_password(attrs['new_password'], self.context['request'].user)
        return attrs


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            'id',
            'full_name',
            'phone',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'postal_code',
            'country',
            'is_default',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class NewsletterSerializer(serializers.ModelSerializer):
    class Meta:
        model = NewsletterSubscriber
        fields = ['id', 'email', 'created_at']
        read_only_fields = ['id', 'created_at']


class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'subject', 'message', 'created_at']
        read_only_fields = ['id', 'created_at']
