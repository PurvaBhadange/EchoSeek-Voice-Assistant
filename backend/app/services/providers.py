"""Async provider transport. Avoid logging credentials, audio, and prompts."""

import asyncio

import httpx


class ProviderError(Exception):
    pass


async def post(client, url, **kwargs):
    for attempt in range(2):
        try:
            response = await client.post(url, **kwargs)
            if response.status_code == 200:
                return response.json()
            if response.status_code not in {502, 503, 504}:
                raise ProviderError
        except (httpx.TimeoutException, httpx.ConnectError):
            pass
        except (httpx.HTTPError, ValueError):
            raise ProviderError from None
        if attempt == 0:
            await asyncio.sleep(0.25)
    raise ProviderError
