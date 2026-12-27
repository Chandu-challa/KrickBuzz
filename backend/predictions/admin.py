from django.contrib import admin

from predictions.models import MilestonePrediction, Prediction

admin.site.register(Prediction)
admin.site.register(MilestonePrediction)
