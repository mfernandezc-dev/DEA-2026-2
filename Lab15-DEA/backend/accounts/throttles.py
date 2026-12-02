from rest_framework.throttling import SimpleRateThrottle


class TokenPostThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        address = request.META.get('REMOTE_ADDR')
        if request.method != 'POST' or not address:
            return None
        return self.cache_format % {'scope': self.scope, 'ident': address}


class TokenObtainThrottle(TokenPostThrottle):
    scope = 'jwt_obtain'


class TokenRefreshThrottle(TokenPostThrottle):
    scope = 'jwt_refresh'
