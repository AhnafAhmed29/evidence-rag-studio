"""Sanitized provider failures. Raw upstream errors may contain prompts or credentials."""

import math
import re
import time
from email.utils import parsedate_to_datetime
from typing import Any, Literal

import httpx

LimitCode = Literal["provider_rate_limited", "provider_quota_exhausted"]
NAMES = {
    "groq": "Groq",
    "gemini": "Gemini",
    "openai": "OpenAI",
    "anthropic": "Anthropic",
    "ollama": "Ollama",
}
GEMINI_KEY_RESTRICTIONS = (
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_IP_ADDRESS_BLOCKED",
)


class ProviderFailure(Exception):
    def __init__(self, provider: str, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.provider, self.code, self.message, self.status = provider, code, message, status

    def detail(self) -> dict[str, Any]:
        return {"code": self.code, "provider": self.provider, "message": self.message}


class ProviderLimit(ProviderFailure):
    def __init__(self, provider: str, code: LimitCode, retry_after: int | None):
        name = NAMES.get(provider, "The provider")
        message = (
            f"{name} API quota or credits are exhausted. Check your provider account and plan."
            if code == "provider_quota_exhausted"
            else f"{name} API usage limit reached. Wait before retrying or choose another provider."
        )
        super().__init__(provider, code, message, status=429)
        self.retry_after = retry_after

    def detail(self) -> dict[str, Any]:
        return {**super().detail(), "retry_after_seconds": self.retry_after}


def bounded_delay(value: float) -> int | None:
    # Never invent a reset time for invalid or implausible metadata.
    return math.ceil(value) if math.isfinite(value) and 0 <= value <= 31 * 86400 else None


def retry_delay(response: httpx.Response, error: dict[str, Any]) -> int | None:
    value = response.headers.get("retry-after")
    if value:
        try:
            result = bounded_delay(float(value))
        except ValueError:
            try:
                date = parsedate_to_datetime(value)
                result = (
                    bounded_delay(max(0, date.timestamp() - time.time())) if date.tzinfo else None
                )
            except (ValueError, TypeError, OverflowError):
                result = None
        if result is not None:
            return result
    details = error.get("details")
    if isinstance(details, list):
        for item in details:
            if (
                not isinstance(item, dict)
                or item.get("@type") != "type.googleapis.com/google.rpc.RetryInfo"
            ):
                continue
            delay = item.get("retryDelay")
            if isinstance(delay, str) and re.fullmatch(r"\d+(?:\.\d+)?s", delay):
                return bounded_delay(float(delay[:-1]))
    return None


def check_response(response: httpx.Response, provider: str) -> None:
    if response.is_success:
        return
    try:
        body = response.json()
    except ValueError:
        body = {}
    error = body.get("error", {}) if isinstance(body, dict) else {}
    if not isinstance(error, dict):
        error = {}
    codes = [error.get("code"), error.get("type"), error.get("status")]
    quota_codes = {
        "insufficient_quota",
        "quota_exceeded",
        "billing_hard_limit_reached",
        "daily_limit_exceeded",
        "monthly_limit_exceeded",
        "insufficient_credits",
    }
    quota = response.status_code == 402 or any(
        isinstance(code, str) and code in quota_codes for code in codes
    )
    # Gemini identifies daily/monthly quotas structurally; generic 429s also cover burst limits.
    details = error.get("details")
    if isinstance(details, list):
        for item in details:
            if (
                not isinstance(item, dict)
                or item.get("@type") != "type.googleapis.com/google.rpc.QuotaFailure"
            ):
                continue
            violations = item.get("violations", [])
            if isinstance(violations, list):
                quota = quota or any(
                    isinstance(v, dict)
                    and isinstance(v.get("quotaId"), str)
                    and any(term in v["quotaId"].casefold() for term in ("perday", "permonth"))
                    for v in violations
                )
    if response.status_code == 429 or (quota and response.status_code in {400, 402, 403}):
        raise ProviderLimit(
            provider,
            "provider_quota_exhausted" if quota else "provider_rate_limited",
            retry_delay(response, error),
        )
    if provider == "gemini":
        reasons = (
            [
                item.get("reason")
                for item in details
                if isinstance(item, dict)
                and item.get("@type") == "type.googleapis.com/google.rpc.ErrorInfo"
            ]
            if isinstance(details, list)
            else []
        )
        if response.status_code in {400, 401, 403} and "API_KEY_INVALID" in reasons:
            raise ProviderFailure(
                provider,
                "provider_authentication_failed",
                "Gemini rejected the API key. Check the key in the root .env and "
                "its restrictions in Google AI Studio.",
                422,
            )
        if response.status_code in {400, 401, 403} and any(
            reason in GEMINI_KEY_RESTRICTIONS for reason in reasons
        ):
            raise ProviderFailure(
                provider,
                "provider_key_restricted",
                "Gemini denied this API key because of its restrictions. In the matching "
                "Google project, check that the key allows Gemini API calls from your backend.",
                422,
            )
        if response.status_code in {400, 403} and "SERVICE_DISABLED" in reasons:
            raise ProviderFailure(
                provider,
                "provider_api_disabled",
                "The Generative Language API is disabled in this key's Google project. "
                "Check the project in Google AI Studio or Google Cloud Console.",
                422,
            )
        if response.status_code in {400, 403} and (
            error.get("status") == "FAILED_PRECONDITION"
            or "FREE_TIER_VERIFICATION_REQUIRED" in reasons
        ):
            raise ProviderFailure(
                provider,
                "provider_project_unavailable",
                "Gemini rejected this project's access. Check verification, location, "
                "and free-tier eligibility in Google AI Studio, or use Local extractive.",
                422,
            )
        if response.status_code == 403:
            message = (
                "Gemini denied access (HTTP 403). Check the key and project in Google AI Studio "
                "and run the Gemini generation check."
                if error.get("status") == "PERMISSION_DENIED"
                else "The Gemini endpoint returned HTTP 403 without a recognized denial code. "
                "Run the Gemini check and review project access or network proxy settings."
            )
            raise ProviderFailure(provider, "provider_permission_denied", message, 422)
        if response.status_code == 404:
            raise ProviderFailure(
                provider,
                "provider_model_unavailable",
                "Gemini could not find or access the configured model. Check the exact model "
                "ID and its generateContent support for your project.",
                422,
            )
        if response.status_code == 504:
            raise ProviderFailure(
                provider,
                "provider_timeout",
                "Gemini ran out of time. Try a focused question, a faster model available "
                "to your project, or Local extractive.",
                504,
            )
    if response.status_code in {401, 403}:
        raise ProviderFailure(
            provider,
            "provider_authentication_failed",
            f"{NAMES.get(provider, 'Provider')} could not authorize this request. "
            "Check the server API key and model access.",
            status=422,
        )
    if response.status_code in {400, 404, 422}:
        raise ProviderFailure(
            provider,
            "provider_configuration_error",
            f"{NAMES.get(provider, 'Provider')} rejected this request. "
            "Check the configured model and structured-output support.",
            status=422,
        )
    if provider == "gemini":
        hints = {
            500: "Gemini reported an internal error. Retry once later or try another model.",
            502: "A gateway returned an error. Check Gemini's status or your network proxy.",
            503: "The service may be busy. Wait briefly and retry once or choose another model.",
        }
        hint = hints.get(response.status_code, "Try again later or choose Local extractive.")
        raise ProviderFailure(
            provider,
            "provider_unavailable",
            f"The Gemini request failed (upstream HTTP {response.status_code}). {hint}",
        )
    raise ProviderFailure(
        provider,
        "provider_unavailable",
        f"{NAMES.get(provider, 'Provider')} is temporarily unavailable. "
        "Try again later or choose local extractive mode.",
    )
