from __future__ import annotations

from io import BytesIO
from pathlib import PurePosixPath

from sectorstock.config import data_root, setting


class DataStore:
    """Local folders by default; Azure Blob Storage when configured."""

    def __init__(self):
        self.root = data_root()
        self.connection_string = setting("AZURE_STORAGE_CONNECTION_STRING")
        self.account_url = setting("AZURE_STORAGE_ACCOUNT_URL")
        self.service = None
        if self.connection_string or self.account_url:
            from azure.identity import DefaultAzureCredential
            from azure.storage.blob import BlobServiceClient

            self.service = (
                BlobServiceClient.from_connection_string(self.connection_string)
                if self.connection_string
                else BlobServiceClient(account_url=self.account_url, credential=DefaultAzureCredential())
            )

    @property
    def is_azure(self) -> bool:
        return self.service is not None

    def _container(self, layer: str) -> str:
        default = {"bronze": "bronze", "silver": "silver", "gold": "gold"}[layer]
        return setting(f"{layer.upper()}_CONTAINER", default) or default

    def write(self, layer: str, name: str, payload: bytes, content_type: str = "application/octet-stream") -> None:
        safe_name = str(PurePosixPath(name)).lstrip("/")
        if self.is_azure:
            from azure.storage.blob import ContentSettings

            self.service.get_blob_client(self._container(layer), safe_name).upload_blob(
                payload,
                overwrite=True,
                content_settings=ContentSettings(content_type=content_type),
            )
            return
        path = self.root / layer / safe_name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(payload)

    def read(self, layer: str, name: str) -> bytes:
        if self.is_azure:
            return self.service.get_blob_client(self._container(layer), name).download_blob().readall()
        return (self.root / layer / name).read_bytes()

    def list(self, layer: str, prefix: str = "") -> list[str]:
        if self.is_azure:
            container = self.service.get_container_client(self._container(layer))
            return sorted(blob.name for blob in container.list_blobs(name_starts_with=prefix))
        base = self.root / layer
        if not base.exists():
            return []
        return sorted(
            path.relative_to(base).as_posix()
            for path in base.rglob("*")
            if path.is_file() and path.relative_to(base).as_posix().startswith(prefix)
        )

    def delete(self, layer: str, name: str) -> None:
        """Delete one exact object from a data layer."""
        safe_name = str(PurePosixPath(name)).lstrip("/")
        if self.is_azure:
            self.service.get_blob_client(self._container(layer), safe_name).delete_blob(delete_snapshots="include")
            return
        path = self.root / layer / safe_name
        if path.is_file():
            path.unlink()

    def read_parquet(self, layer: str, name: str):
        import pandas as pd

        return pd.read_parquet(BytesIO(self.read(layer, name)))

    def write_parquet(self, layer: str, name: str, frame) -> None:
        buffer = BytesIO()
        frame.to_parquet(buffer, index=False, compression="snappy")
        self.write(layer, name, buffer.getvalue(), "application/vnd.apache.parquet")
