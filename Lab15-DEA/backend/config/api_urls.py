from django.urls import include, path
from django.views.decorators.cache import never_cache
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from accounts.throttles import TokenObtainThrottle, TokenRefreshThrottle
from catalog.urls import router as catalog_router
from quiz.urls import router as quiz_router

router = DefaultRouter()
router.registry.extend(quiz_router.registry)
router.registry.extend(catalog_router.registry)

urlpatterns = [
    path(
        'token/', never_cache(TokenObtainPairView.as_view(throttle_classes=[TokenObtainThrottle])),
        name='token_obtain_pair',
    ),
    path(
        'token/refresh/', never_cache(TokenRefreshView.as_view(throttle_classes=[TokenRefreshThrottle])),
        name='token_refresh',
    ),
    path('orders/', include('orders.urls')),
    *router.urls,
]
