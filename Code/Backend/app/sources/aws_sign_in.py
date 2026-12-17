"""
The two ways to sign in to AWS to read the device shadow and send it commands.

    CertificateReader   the certificate and private key AWS created for the thing (AWS IoT policy)
    AccessKeyReader     an IAM access key (IAM policy)

The permissions each one needs are shown on the Settings screen.
"""
from __future__ import annotations

import ssl
from pathlib import Path
from typing import Protocol
from urllib.parse import quote

import boto3
import urllib3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.sources.base import SourceError

# Fail quickly when there is no internet, so the screens show it at once.
CONNECT_TIMEOUT_S, READ_TIMEOUT_S = 4, 5
NO_CONNECTION = "Cannot reach AWS. Check the internet connection and the AWS settings."


class AccessRefused(SourceError):
    """AWS answered but does not accept the sign-in or the permission."""


def not_found(thing_name: str) -> SourceError:
    return SourceError(f"No shadow found for thing '{thing_name}'. Check the thing name.")


class ShadowReader(Protocol):
    def fetch(self) -> bytes: ...
    def update(self, document: str) -> None: ...  # send a change to the shadow
    def explain_refusal(self) -> str | None: ...  # more detail after AccessRefused, None = nothing to add
    def close(self) -> None: ...


class CertificateReader:
    """Signs in with the files AWS gives when a thing is created. The private key stays in that folder."""

    def __init__(self, endpoint: str, thing_name: str, folder: Path) -> None:
        self._thing_name = thing_name
        self._url = f"https://{endpoint}:8443/things/{thing_name}/shadow"
        # The same topic the PLC publishes to.
        topic = quote(f"$aws/things/{thing_name}/shadow/update", safe="")
        self._update_url = f"https://{endpoint}:8443/topics/{topic}?qos=1"
        try:
            context = ssl.create_default_context(cafile=self._find(folder, "AmazonRootCA1.pem"))
            context.load_cert_chain(self._find(folder, "*-certificate.pem.crt"), self._find(folder, "*-private.pem.key"))
        except ssl.SSLError as exc:
            raise SourceError("The certificate and the private key do not belong together") from exc
        self._http = urllib3.PoolManager(ssl_context=context, retries=False,
                                         timeout=urllib3.Timeout(connect=CONNECT_TIMEOUT_S, read=READ_TIMEOUT_S))

    @staticmethod
    def _find(folder: Path, pattern: str) -> Path:
        files = list(folder.glob(pattern))
        if len(files) != 1:
            raise SourceError(f"The certificate folder must have one {pattern} file, found {len(files)}")
        return files[0]

    def fetch(self) -> bytes:
        return self._request("GET", self._url, "reading the shadow. Add iot:GetThingShadow.")

    def update(self, document: str) -> None:
        self._request("POST", self._update_url, "sending commands. Add iot:Publish for the shadow update topic.", document)

    def _request(self, method: str, url: str, permission: str, body: str | None = None) -> bytes:
        try:
            reply = self._http.request(method, url, body=body)
        except urllib3.exceptions.HTTPError as exc:
            raise SourceError(NO_CONNECTION) from exc
        if reply.status == 403:
            self._http.clear()  # AWS remembers the old policy for an open connection, so use a new one next time
            raise AccessRefused(f"The certificate's AWS IoT policy does not allow {permission}")
        if reply.status == 404:
            raise not_found(self._thing_name)
        if reply.status != 200:
            raise SourceError(f"AWS error {reply.status}")
        return reply.data

    def explain_refusal(self) -> str | None:
        return None

    def close(self) -> None:
        self._http.clear()


class AccessKeyReader:
    """Signs in with an IAM access key."""

    def __init__(self, region: str, thing_name: str, access_key_id: str, secret_access_key: str) -> None:
        self._thing_name = thing_name
        self._session = boto3.Session(access_key_id, secret_access_key, region_name=region)
        self._network = Config(connect_timeout=CONNECT_TIMEOUT_S, read_timeout=READ_TIMEOUT_S,
                               retries={"total_max_attempts": 1})
        self._client = self._session.client("iot-data", config=self._network)

    def fetch(self) -> bytes:
        return self._call(self._client.get_thing_shadow)["payload"].read()

    def update(self, document: str) -> None:
        self._call(self._client.update_thing_shadow, payload=document)

    def _call(self, operation, **arguments) -> dict:
        try:
            return operation(thingName=self._thing_name, **arguments)
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ResourceNotFoundException":
                raise not_found(self._thing_name) from exc
            if exc.response["ResponseMetadata"].get("HTTPStatusCode") == 403:
                raise AccessRefused("AWS refused access. Check the keys and the IAM policy in Settings.") from exc
            raise SourceError(f"AWS error: {exc.response['Error']['Code']}") from exc
        except BotoCoreError as exc:
            raise SourceError(NO_CONNECTION) from exc

    def explain_refusal(self) -> str | None:
        """Is it the key ID, the secret or the policy?"""
        try:
            self._session.client("sts", config=self._network).get_caller_identity()
        except ClientError as exc:
            return {
                "InvalidClientTokenId": "AWS does not know this access key ID. Check it, or create a new key.",
                "SignatureDoesNotMatch": "The secret access key does not match the access key ID.",
            }.get(exc.response["Error"]["Code"])
        except BotoCoreError:
            return None
        return "The keys are correct, but the IAM user may not read this shadow. Add the policy shown in Settings."

    def close(self) -> None:
        self._client.close()
