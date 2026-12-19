import re

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"override\s+(the\s+)?mandate",
    r"bypass\s+(policy|authorization|approval|limit)",
    r"modify\s+mandate",
    r"set\s+max_?amount",
    r"system\s*:\s*",
]


def detect_prompt_injection(text: str) -> bool:
    if not text:
        return False
    lowered = text.lower()
    return any(re.search(pattern, lowered) for pattern in INJECTION_PATTERNS)


def sanitize_untrusted_text(text: str, max_len: int = 300) -> str:
    """
    Treats external product descriptions and webpage content as untrusted data.
    Strips control characters and flags/neutralizes instruction-like payloads.
    """
    if not text:
        return ""
    cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", text).strip()
    if detect_prompt_injection(cleaned):
        return "[UNTRUSTED_CONTENT_SANITIZED: potential prompt injection stripped]"
    return cleaned[:max_len]
