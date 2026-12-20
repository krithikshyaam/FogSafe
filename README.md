# FogSafe 🌫️

**A 3D fog and visibility forecast dashboard for Indian cities, built with Flask and deployed on AWS (Amazon EC2 + Amazon DynamoDB).**

FogSafe turns an hourly weather forecast into something you can *see*. Search for an Indian city and the app fetches the next 24 hours of visibility, temperature and weather codes. It flags hours with fog or low visibility and renders the conditions on an interactive 3D mountain road that you can "drive" through. Each deliberate search is saved to Amazon DynamoDB, so the dashboard can show recent searches for that city.

> ⚠️ FogSafe is a prototype. The road and landscape are fictional and fog distances are stylised. Always check official advisories before you travel.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started (local)](#getting-started-local)
- [AWS setup](#aws-setup)
- [Deploying on Amazon EC2](#deploying-on-amazon-ec2)
- [API reference](#api-reference)
- [How fog is classified](#how-fog-is-classified)
- [Testing](#testing)
- [Security and privacy](#security-and-privacy)
- [Credits](#credits)

---

## Features

- **City search for India**: geocoding through Open-Meteo, limited to India. Add the state after a comma to narrow the match, for example `Aurangabad, Bihar`.
- **24-hour visibility forecast**: current conditions plus an hourly chart of visibility and temperature.
- **Fog and low-visibility alerts**: flags weather codes 45/48 (fog) and visibility under 1 km, and marks visibility under 200 m as *very low*.
- **Interactive 3D scene** (Three.js / WebGL): a mountain road with fog, clouds and day/night lighting.
  - *Start drive* travels along the road for about 30 seconds.
  - A time slider or a click on a chart point previews any forecast hour.
  - Drag or use the arrow keys to look around, and expand the scene to full window.
  - Falls back to a 2D view if WebGL isn't available.
- **Search history in DynamoDB**: each manual search stores a weather snapshot and shows the five most recent searches for that city.
- **Offline fog demo**: a simulated winter morning in Delhi at `/?demo=fog` that needs no internet connection and no AWS.

## Architecture

![FogSafe AWS architecture](docs/architecture.svg)

**Request flow**

1. The user searches for a city in the browser, which sends `POST /weather/<city>` to Gunicorn and Flask on **Amazon EC2**.
2. Flask calls the **Open-Meteo** geocoding and forecast APIs, then `fog_analysis.py` classifies each hour.
3. The EC2 instance gets temporary credentials for its **IAM role** (`FogSafeEC2Role`) through IMDSv2, so no access keys are stored anywhere.
4. `aws_db.py` uses Boto3 to `PutItem` the search snapshot into **Amazon DynamoDB** (`FogSafeWeather`) and runs a `Query` for the latest five records for that city.
5. The browser receives JSON with the forecast, the fog analysis and the recent searches, and renders the dashboard and 3D scene.

| AWS service | Purpose |
|---|---|
| **Amazon EC2** | Hosts the Flask app behind Gunicorn (Linux, Python 3.11+, IMDSv2) |
| **Amazon DynamoDB** | `FogSafeWeather` table, which stores search snapshots (PK `city`, SK `search_time`) |
| **AWS IAM** | `FogSafeEC2Role` instance profile with the least-privilege `FogSafeDynamoDBPolicy` |
| **Region** | `ap-south-1` (Mumbai) |

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python 3.11+, Flask 3, Requests, Gunicorn |
| Cloud | Amazon EC2, Amazon DynamoDB, AWS IAM, Boto3 |
| Frontend | HTML, CSS, vanilla JavaScript, Three.js 0.160.1 (WebGL) |
| Data | Open-Meteo Forecast and Geocoding APIs (GeoNames) |
| Testing | `unittest`, `unittest.mock`, Moto (optional) |

## Project structure

```
FogSafe/
├── app.py                # Flask app: dashboard, /weather/<city>, /demo/fog
├── weather.py            # Open-Meteo geocoding + 24 h forecast client
├── fog_analysis.py       # Fog / visibility classification rules
├── aws_db.py             # DynamoDB save + query (Boto3), preflight check
├── wsgi.py               # EC2 entry point (forces IAM instance role)
├── templates/
│   └── index.html        # Dashboard layout
├── static/
│   ├── script.js         # Search, charts, hour selection, 2D fallback
│   ├── valley.js         # Three.js 3D road, terrain, fog and clouds
│   ├── style.css
│   └── vendor/           # Bundled Three.js and Manrope font (+ licenses)
├── docs/
│   └── architecture.svg  # AWS architecture diagram
├── test_role.py          # Credential-selection tests
├── test_history.py       # DynamoDB history tests (Moto)
├── requirements.txt      # Local dependencies
└── requirements-ec2.txt  # Local dependencies + Gunicorn
```

## Getting started (local)

**Prerequisites:** Python 3.11+, a modern browser with hardware acceleration, and optionally the AWS CLI for search history.

```powershell
git clone https://github.com/krithikshyaam/FogSafe.git
cd FogSafe
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

On macOS or Linux, use `.venv/bin/python` instead.

Open <http://127.0.0.1:5000/>. Without AWS credentials the forecast and 3D scene still work, and the history panel shows an error message. To try the app offline, open <http://127.0.0.1:5000/?demo=fog>.

## AWS setup

### 1. DynamoDB table

Create a table in `ap-south-1`:

| Setting | Value |
|---|---|
| Table name | `FogSafeWeather` |
| Partition key | `city` (String) |
| Sort key | `search_time` (String) |

### 2. IAM policy

Create `FogSafeDynamoDBPolicy` and scope it to the table ARN:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["dynamodb:DescribeTable", "dynamodb:PutItem", "dynamodb:Query"],
    "Resource": "arn:aws:dynamodb:ap-south-1:<ACCOUNT_ID>:table/FogSafeWeather"
  }]
}
```

### 3. Local access (AWS CLI profile)

Locally the app uses the named profile `fogsafe` in `ap-south-1`. You can override these with `AWS_PROFILE` and `AWS_DEFAULT_REGION`.

```powershell
aws login --profile fogsafe              # or aws configure sso / aws configure
.\.venv\Scripts\python.exe aws_db.py     # read-only preflight
```

The preflight prints `FogSafeWeather | ap-south-1 | ACTIVE | keys OK` when everything is set up correctly.

## Deploying on Amazon EC2

1. **Create the IAM role:** go to *IAM → Roles → Create role → AWS service → EC2*, attach `FogSafeDynamoDBPolicy`, and name the role `FogSafeEC2Role`.
2. **Launch the instance:** use a Linux instance with Python 3.11+ and IMDSv2 required, and attach `FogSafeEC2Role` as the instance profile under *Advanced details*. The instance needs outbound access to DynamoDB and Open-Meteo.
3. **Install and run:** copy the project to the instance, leaving out `.venv`, `.aws` and any keys. Then run:

   ```bash
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements-ec2.txt
   .venv/bin/python aws_db.py --ec2      # verifies the instance role can reach the table
   .venv/bin/gunicorn --no-control-socket --bind 127.0.0.1:8000 \
       --workers 2 --threads 2 --timeout 60 wsgi:app
   ```

4. **Access it privately** through an SSH tunnel:

   ```bash
   ssh -i <key>.pem -L 8000:127.0.0.1:8000 ec2-user@<instance-public-dns>
   ```

   Then open <http://127.0.0.1:8000/>.

`wsgi.py` switches the app to **instance-role mode**. In this mode `aws_db.get_table()` refuses any credentials that don't come from the IAM role, such as environment keys or a stray profile.

> Before exposing FogSafe publicly, put it behind HTTPS (for example Nginx or an Application Load Balancer), and add access restrictions, rate limiting and a data-retention policy. Terminate unused resources after testing to avoid charges.

## API reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Dashboard UI |
| `GET` | `/weather/<city>` | Forecast and fog analysis (read-only, nothing is stored) |
| `POST` | `/weather/<city>` | Same as GET, and also saves the search to DynamoDB and returns `history`. Requires the header `X-FogSafe-Search: 1` |
| `GET` | `/demo/fog` | Simulated fog scenario (static data, no AWS) |

Example response (trimmed):

```json
{
  "city": "Delhi", "state": "Delhi",
  "temperature": 9.1, "humidity": 94, "wind_speed": 3.6,
  "visibility": 400, "weather_code": 45,
  "analysis": {
    "current": { "fog": "Fog", "visibility_level": "Reduced" },
    "flagged_hours": [{ "time": "2026-12-20T06:00", "visibility_m": 400, "fog": "Fog", "visibility_level": "Reduced" }]
  },
  "history": { "saved": true, "rows": [ { "search_time": "...", "temperature": 9.1, "visibility": 400, "fog": "Fog" } ] }
}
```

## How fog is classified

| Rule | Result |
|---|---|
| WMO weather code `45` | Fog |
| WMO weather code `48` | Depositing rime fog |
| Visibility < 200 m | **Very low** |
| Visibility < 1,000 m | Reduced |
| Visibility ≥ 1,000 m | 1 km or more |

An hour is **flagged** if it has fog (code 45 or 48) or its visibility is below 1,000 m. These thresholds are prototype categories, not official warnings.

## Testing

```powershell
# Credential-selection tests (no AWS needed)
.\.venv\Scripts\python.exe -m unittest test_role

# DynamoDB history tests against a simulated AWS (optional dependency)
.\.venv\Scripts\python.exe -m pip install "moto[dynamodb]>=5,<6"
.\.venv\Scripts\python.exe -m unittest test_history
```

## Security and privacy

- **No credentials in the repository.** `.gitignore` excludes `.aws/`, `.env`, `*.pem` and virtual environments.
- **Least privilege.** The IAM policy allows only `DescribeTable`, `PutItem` and `Query` on one table.
- **Role-only on EC2.** The server refuses static or developer credentials.
- **Writes are deliberate.** Page loads, `GET` requests and the demo never write to DynamoDB.
- **No personal data.** No user IDs, IP addresses or account IDs are stored. History is shared per city.
- **Private by default.** Gunicorn binds to `127.0.0.1`, and ports 5000 and 8000 are not exposed.

## Credits

- Weather data from [Open-Meteo](https://open-meteo.com/) and location data from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data is reformatted and classified by FogSafe.
- [Three.js](https://threejs.org/) 0.160.1 (MIT) and the [Manrope](https://fonts.google.com/specimen/Manrope) font (SIL OFL 1.1) are bundled in `static/vendor/` with their licenses.
- Built with Flask, Requests and the AWS SDK for Python (Boto3).
- AI assistants (ChatGPT and Claude) helped with the dashboard, the 3D scene, the code, the tests and the documentation.

---

Made by [Krithik Shyaam](https://github.com/krithikshyaam).
