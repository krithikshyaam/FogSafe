"""FogSafe Flask application."""
from datetime import datetime, timedelta

import requests
from flask import Flask, jsonify, render_template, request

import aws_db

from fog_analysis import analyze_weather
from weather import get_weather

app = Flask(__name__)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/weather/<city>", methods=["GET", "POST"])
def weather(city):
    if request.method == "POST" and request.headers.get("X-FogSafe-Search") != "1":
        return jsonify(error="Use the dashboard search form."), 400
    city = city.strip()
    if not 2 <= len(city) <= 100:
        return jsonify(error="Enter a city name between 2 and 100 characters."), 400
    try:
        data = get_weather(city)
        if "error" in data:
            return jsonify(data), 404
        data["analysis"] = analyze_weather(data)
    except (requests.RequestException, KeyError, TypeError, ValueError):
        return jsonify(error="Weather data unavailable. Retry or try the fog demo."), 503


    # Page loads and GET requests are read-only. Only a deliberate search saves.
    if request.method == "POST":
        history = {"saved": False, "rows": []}
        try:
            table = aws_db.get_table(use_ec2_role=app.config.get("USE_EC2_ROLE", False))
            aws_db.save_search(table, data)
            history["saved"] = True
            history["rows"] = aws_db.recent_searches(table, data["city"])
        except aws_db.AWS_ERRORS as exc:
            history["error"] = aws_db.error_code(exc)
            app.logger.warning("DynamoDB history error: %s", history["error"])
        data["history"] = history
    return jsonify(data)


@app.route("/demo/fog")
def fog_demo():
    """Static example data, kept separate from the real forecast endpoint."""
    start = datetime(2026, 12, 19, 6)
    distances = [150, 180, 350, 650, 950, 1600, 2700, 3900, 4900, 5600, 6400,
                 6600, 5900, 4700, 4000, 3800, 3200, 2900, 2500, 1900, 1500, 1200, 850, 600]
    data = {
        "demo": True, "city": "Delhi", "state": "Simulated winter morning",
        "temperature": 8.5, "humidity": 96, "wind_speed": 4.2, "is_day": 0,
        "time": "2026-12-19T06:00", "weather_code": 45, "visibility": 150,
        "hourly": {
            "time": [(start + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(24)],
            "visibility": distances,
            "temperature_2m": [8.5, 9, 10, 12, 13, 15, 16, 17, 18, 19, 18, 17,
                               16, 14, 13, 12, 12, 11, 10, 10, 9, 8, 7.5, 7],
            "weather_code": [45 if m < 900 else 2 for m in distances],
        }
    }
    data["analysis"] = analyze_weather(data)
    return jsonify(data)


if __name__ == "__main__":
    app.run()
