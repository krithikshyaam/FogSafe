# FogSafe: submission description

**Repository:** https://github.com/krithikshyaam/FogSafe
**Architecture diagram:** [docs/architecture.svg](architecture.svg)

## One-line summary

FogSafe is a 3D fog and visibility forecast dashboard for Indian cities. It runs as a Flask app on Amazon EC2 and stores search history in Amazon DynamoDB.

## Problem

Dense winter fog across North India causes road accidents, flight delays and train cancellations every year. Forecast data on visibility already exists, but it comes as raw numbers in metres and WMO weather codes, which are hard for an ordinary traveller to interpret. People need a quick and intuitive answer to one question: *how bad will visibility be on my route, and when will it clear?*

## Solution

FogSafe turns the hourly forecast into a picture. Users search for an Indian city and see:

- **Current conditions and a 24-hour visibility chart**, with hours flagged for fog (WMO codes 45/48) or visibility below 1 km. Visibility below 200 m is highlighted as *very low*.
- **An interactive 3D mountain road** built with Three.js and WebGL. Fog density, sky and lighting follow the selected forecast hour. Users can "drive" the road, scrub through the day on a time slider, and watch the fog lift.
- **Recent search history** for each city, stored in Amazon DynamoDB, so people can compare snapshots over time.
- **An offline fog demo** that simulates a winter morning in Delhi, for presentations without network access.

## How AWS is used

| Service | Role in FogSafe |
|---|---|
| **Amazon EC2** | Hosts the Flask application behind Gunicorn on a Linux instance with IMDSv2 required. |
| **Amazon DynamoDB** | The `FogSafeWeather` table (partition key `city`, sort key `search_time`) stores a snapshot of each search. Saving is a `PutItem`, and history is a `Query` for the latest five records, using consistent reads. |
| **AWS IAM** | The `FogSafeEC2Role` instance profile holds a least-privilege policy that allows only `DescribeTable`, `PutItem` and `Query` on the one table. |

**Request flow:** browser → Gunicorn/Flask on EC2 → Open-Meteo geocoding and forecast → fog classification → DynamoDB write and query using the instance role's temporary credentials → JSON back to the browser → 3D render.

## Security and responsible design

- **No access keys anywhere.** In production mode the app refuses any credentials that don't come from the EC2 instance role.
- **Least-privilege IAM** scoped to a single table ARN.
- **Writes only happen on deliberate searches.** Page loads, GET requests and the demo are read-only, which keeps costs and noise down.
- **No personal data is stored.** There are no user IDs, IPs or account IDs, and history is shared per city.
- **The server is private by default.** It binds to `127.0.0.1` and is reached through an SSH tunnel.
- **Credential handling is unit-tested,** and the DynamoDB history logic is tested offline with Moto.

## Tech stack

Python 3.11, Flask, Gunicorn, Boto3, Amazon EC2, Amazon DynamoDB, AWS IAM, Three.js (WebGL), vanilla JavaScript and CSS, and the Open-Meteo APIs.

## What's next

- Put the app behind HTTPS with an Application Load Balancer and AWS Certificate Manager.
- Add a DynamoDB TTL for automatic data retention.
- Send route-based fog alerts with Amazon SNS.
- Run scheduled forecast refreshes with Amazon EventBridge and AWS Lambda.

## Credits

Weather data comes from Open-Meteo and location data from GeoNames (CC BY 4.0). FogSafe uses Three.js (MIT) and the Manrope font (OFL). AI assistants (ChatGPT and Claude) helped with the code, tests and documentation.
