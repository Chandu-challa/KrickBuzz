"""WebSocket URL routing for Django Channels."""

from django.urls import re_path

from realtime.consumers import MatchStreamConsumer

websocket_urlpatterns = [
    re_path(r"^ws/?$", MatchStreamConsumer.as_asgi()),
]
