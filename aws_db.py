"""DynamoDB history for FogSafe. No credentials in project files."""
import os
from datetime import datetime, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

PROFILE = os.getenv("AWS_PROFILE", "fogsafe")
REGION = os.getenv("AWS_DEFAULT_REGION", "ap-south-1")
TABLE = "FogSafeWeather"
AWS_ERRORS = (BotoCoreError, ClientError)


def get_table(use_ec2_role=False):
    if use_ec2_role:
        session = boto3.Session(region_name=REGION)
        credentials = session.get_credentials()
        if credentials is None or credentials.method != "iam-role":
            # Refuse accidental developer or static credentials on the server.
            raise NoCredentialsError()
    else:
        session = boto3.Session(profile_name=PROFILE, region_name=REGION)
    config = Config(connect_timeout=3, read_timeout=5, retries={"total_max_attempts": 2})
    return session.resource("dynamodb", config=config).Table(TABLE)


def save_search(table, data):
    """Use the actual UTC search time so repeat searches yield distinct records."""
    item = {
        "city": data["city"],
        "search_time": datetime.now(timezone.utc).isoformat(timespec="microseconds"),
        "state": data.get("state"),
        "weather_time_ist": data.get("time"),
        "fog": data["analysis"]["current"]["fog"],
        "flagged_hours": len(data["analysis"]["flagged_hours"]),
    }
    for field in ("temperature", "humidity", "wind_speed", "visibility", "weather_code"):
        value = data.get(field)
        if value is not None:
            item[field] = Decimal(str(value))
    table.put_item(Item=item, ConditionExpression="attribute_not_exists(city)")


def recent_searches(table, city):
    """Immediately query the latest five records, exposing only dashboard fields."""
    result = table.query(KeyConditionExpression=Key("city").eq(city),
                         ScanIndexForward=False, ConsistentRead=True, Limit=5)
    fields = ("search_time", "state", "temperature", "visibility", "fog")
    return [{k: float(row[k]) if isinstance(row.get(k), Decimal) else row.get(k)
             for k in fields} for row in result["Items"]]


def error_code(exc):
    if isinstance(exc, ClientError):
        return exc.response.get("Error", {}).get("Code", "ClientError")
    return type(exc).__name__


if __name__ == "__main__":
    # Read-only preflight. Avoid printing identifiers or credentials.
    try:
        import sys
        table = get_table(use_ec2_role="--ec2" in sys.argv)
        keys = {k["KeyType"]: k["AttributeName"] for k in table.key_schema}
        if keys != {"HASH": "city", "RANGE": "search_time"}:
            raise SystemExit("Unexpected table keys. Expected city and search_time.")
        print(f"{TABLE} | {REGION} | {table.table_status} | keys OK")
    except AWS_ERRORS as exc:
        raise SystemExit(f"Check failed ({error_code(exc)}). Check credentials, region and IAM role or local profile.") from None
