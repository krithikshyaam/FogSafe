"""Indian city lookup and 24-hour forecast from Open-Meteo."""
import requests


def get_weather(city):
    response = requests.get(
        "https://geocoding-api.open-meteo.com/v1/search",
        params={"name": city, "count": 1, "countryCode": "IN", "language": "en"},
        timeout=10,
    )
    response.raise_for_status()
    matches = response.json().get("results")
    if not matches:
        return {"error": "City not found in India. Try adding the state."}

    place = matches[0]
    params = {
        "latitude": place["latitude"], "longitude": place["longitude"],
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,visibility,is_day",
        "hourly": "visibility,temperature_2m,weather_code",
        "forecast_hours": 24, "timezone": "auto",
    }
    response = requests.get("https://api.open-meteo.com/v1/forecast", params=params, timeout=10)
    response.raise_for_status()
    forecast = response.json()
    current = forecast["current"]
    return {
        "city": place["name"], "state": place.get("admin1"),
        "latitude": place["latitude"], "longitude": place["longitude"],
        "temperature": current["temperature_2m"], "humidity": current["relative_humidity_2m"],
        "wind_speed": current["wind_speed_10m"], "visibility": current["visibility"],
        "weather_code": current["weather_code"], "time": current["time"],
        "is_day": current.get("is_day"), "hourly": forecast["hourly"],
    }
