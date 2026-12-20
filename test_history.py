"""Local tests. Run with python -m unittest test_history after installing moto[dynamodb]."""
import unittest
from unittest.mock import patch

import boto3
from botocore.exceptions import NoCredentialsError
from moto import mock_aws

from app import app
import aws_db

HEADERS = {"X-FogSafe-Search": "1"}


def example(city):
    return {"city": city.title(), "state": "Sample", "time": "2026-12-18T12:45",
            "temperature": 16.8, "humidity": 53, "wind_speed": 8.9,
            "visibility": 7840.0, "weather_code": 0,
            "hourly": {"time": ["2026-12-18T12:00"], "visibility": [7520.0],
                       "weather_code": [0], "temperature_2m": [16.6]}}


def mock_table():
    db = boto3.resource("dynamodb", region_name="ap-south-1",
                        aws_access_key_id="mock", aws_secret_access_key="mock")
    return db.create_table(TableName=aws_db.TABLE,
        KeySchema=[{"AttributeName": "city", "KeyType": "HASH"},
                   {"AttributeName": "search_time", "KeyType": "RANGE"}],
        AttributeDefinitions=[{"AttributeName": name, "AttributeType": "S"}
                              for name in ("city", "search_time")],
        BillingMode="PAY_PER_REQUEST")


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        weather = patch("app.get_weather", side_effect=example)
        weather.start()
        self.addCleanup(weather.stop)

    @mock_aws
    def test_repeat_searches(self):
        table = mock_table()
        with patch("aws_db.get_table", return_value=table):
            for i in range(6):
                result = self.client.post("/weather/delhi", headers=HEADERS).get_json()
                history = result["history"]
                self.assertTrue(history["saved"])
                self.assertEqual(len(history["rows"]), min(i+1, 5))
                self.assertEqual(history["rows"][0]["temperature"], 16.8)
            times = [r["search_time"] for r in history["rows"]]
            self.assertEqual(times, sorted(times, reverse=True))
            self.assertEqual(len(set(times)), 5)
            other = self.client.post("/weather/Salem", headers=HEADERS).get_json()
            self.assertEqual(len(other["history"]["rows"]), 1)

    def test_no_implicit_saves(self):
        with patch("aws_db.get_table") as db:
            self.assertEqual(self.client.get("/weather/Delhi").status_code, 200)
            self.assertTrue(self.client.get("/demo/fog").get_json()["demo"])
            self.assertEqual(self.client.post("/weather/Delhi").status_code, 400)
            with patch("app.get_weather", return_value={"error":"Missing"}):
                self.assertEqual(self.client.post("/weather/xx", headers=HEADERS).status_code, 404)
            db.assert_not_called()

    def test_missing_login(self):
        with patch("aws_db.get_table", side_effect=NoCredentialsError()):
            result = self.client.post("/weather/Delhi", headers=HEADERS).get_json()
            self.assertEqual(result["temperature"], 16.8)
            self.assertFalse(result["history"]["saved"])

    def test_failed_query(self):
        with patch("aws_db.get_table"), patch("aws_db.recent_searches", side_effect=NoCredentialsError()):
            result = self.client.post("/weather/Delhi", headers=HEADERS).get_json()
            self.assertTrue(result["history"]["saved"])
            self.assertEqual(result["history"]["error"], "NoCredentialsError")
