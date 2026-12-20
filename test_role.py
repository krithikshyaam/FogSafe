"""Offline checks for credential selection."""
import unittest
from unittest.mock import patch

from botocore.exceptions import NoCredentialsError

import aws_db


class RoleTests(unittest.TestCase):
    @patch("aws_db.boto3.Session")
    def test_local_profile(self, session):
        aws_db.get_table()
        session.assert_called_once_with(profile_name=aws_db.PROFILE, region_name=aws_db.REGION)

    @patch("aws_db.boto3.Session")
    def test_instance_role(self, session):
        session.return_value.get_credentials.return_value.method = "iam-role"
        aws_db.get_table(use_ec2_role=True)
        session.assert_called_once_with(region_name=aws_db.REGION)
        session.return_value.resource.return_value.Table.assert_called_with("FogSafeWeather")

    @patch("aws_db.boto3.Session")
    def test_reject_static_credentials(self, session):
        session.return_value.get_credentials.return_value.method = "env"
        with self.assertRaises(NoCredentialsError):
            aws_db.get_table(use_ec2_role=True)
