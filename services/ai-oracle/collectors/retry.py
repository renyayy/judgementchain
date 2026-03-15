"""Retry helper: max 3 attempts, document failures (task A2)."""
import logging
from typing import Callable, TypeVar

logger = logging.getLogger(__name__)
T = TypeVar("T")
MAX_RETRIES = 3


def with_retry(
    name: str,
    fn: Callable[[], T],
) -> tuple[T | None, list[str]]:
    """
    Run fn up to MAX_RETRIES times. Return (result, list of error messages).
    On success: (result, []). On failure: (None, [msg1, msg2, ...]).
    """
    errors: list[str] = []
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            result = fn()
            if attempt > 1:
                logger.info("%s succeeded on attempt %d", name, attempt)
            return (result, [])
        except Exception as e:  # noqa: BLE001
            msg = f"attempt {attempt}/{MAX_RETRIES}: {type(e).__name__}: {e}"
            errors.append(msg)
            logger.warning("%s failed: %s", name, msg)
    return (None, errors)
