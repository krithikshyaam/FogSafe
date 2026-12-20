def check_conditions(visibility, weather_code):
    if weather_code is None:
        fog = "Unknown"
    elif weather_code == 45:
        fog = "Fog"
    elif weather_code == 48:
        fog = "Depositing rime fog"
    else:
        fog = "No fog indicated"

    if visibility is None or visibility < 0:
        level = "Unknown"
    elif visibility < 200:
        level = "Very low"
    elif visibility < 1000:
        level = "Reduced"
    else:
        level = "1 km or more"

    return {"fog": fog, "visibility_level": level}


def analyze_weather(data):
    current = check_conditions(data["visibility"], data["weather_code"])
    hourly = data["hourly"]
    flagged_hours = []

    for time, metres, code in zip(
        hourly["time"], hourly["visibility"], hourly["weather_code"]
    ):
        low_visibility = metres is not None and 0 <= metres < 1000
        if code in (45, 48) or low_visibility:
            flagged_hours.append({
                "time": time,
                "visibility_m": metres,
                **check_conditions(metres, code)
            })

    return {"current": current, "flagged_hours": flagged_hours}
