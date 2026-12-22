from django.contrib import admin

from matches.models import Ball, Innings, Match

admin.site.register(Match)
admin.site.register(Innings)
admin.site.register(Ball)
