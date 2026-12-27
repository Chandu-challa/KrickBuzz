"""Serializers for prediction submission and retrieval."""

from rest_framework import serializers

from predictions.models import Prediction


class PredictionSubmitSerializer(serializers.Serializer):
    # Match PositiveSmallIntegerField DB limit (32767) so endless 'demo' rollover
    # (e.g. innings 195+) always accepts valid predictions.
    innings = serializers.IntegerField(min_value=1, max_value=32767)
    over = serializers.IntegerField(min_value=1, max_value=50)
    bucket = serializers.ChoiceField(choices=Prediction.Bucket.choices)


class PredictionSerializer(serializers.ModelSerializer):
    over = serializers.IntegerField(source="over_number", read_only=True)

    class Meta:
        model = Prediction
        fields = [
            "id",
            "match_id",
            "innings",
            "over",
            "bucket",
            "points",
            "is_scored",
            "submitted_at",
        ]
        read_only_fields = fields
