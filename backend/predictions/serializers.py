"""Serializers for over & milestone prediction submission and retrieval."""

from rest_framework import serializers

from predictions.models import MilestonePrediction, Prediction


class PredictionSubmitSerializer(serializers.Serializer):
    # Match PositiveSmallIntegerField DB limit (32767) so endless 'demo' rollover
    # (e.g. innings 206+) always accepts valid predictions.
    innings = serializers.IntegerField(min_value=1, max_value=32767)
    over = serializers.IntegerField(min_value=1, max_value=50)
    bucket = serializers.ChoiceField(choices=Prediction.Bucket.choices)


class MilestonePredictionSubmitSerializer(serializers.Serializer):
    innings = serializers.IntegerField(min_value=1, max_value=32767)
    milestone_overs = serializers.ChoiceField(choices=MilestonePrediction.Milestone.choices)
    bucket = serializers.CharField(max_length=16)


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
            "actual_runs",
            "actual_bucket",
            "points",
            "is_scored",
            "submitted_at",
        ]
        read_only_fields = fields


class MilestonePredictionSerializer(serializers.ModelSerializer):
    class Meta:
        model = MilestonePrediction
        fields = [
            "id",
            "match_id",
            "innings",
            "milestone_overs",
            "bucket",
            "actual_runs",
            "actual_bucket",
            "points",
            "is_scored",
            "submitted_at",
        ]
        read_only_fields = fields
