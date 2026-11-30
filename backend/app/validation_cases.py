CASES = [
    {
        "id": "WC-01",
        "category": "Word count",
        "prompt": "Explain photosynthesis to a child in exactly 35 words.",
        "expected": "A simple explanation using exactly 35 words."
    },
    {
        "id": "WC-02",
        "category": "Word count",
        "prompt": "Explain why sleep is important. Use exactly 47 words.",
        "expected": "An accurate explanation in exactly 47 words."
    },
    {
        "id": "CL-01",
        "category": "Character limit",
        "prompt": "Describe the benefits of recycling in under 100 characters.",
        "expected": "A meaningful description under 100 characters."
    },
    {
        "id": "CL-02",
        "category": "Character limit",
        "prompt": "Write a motivational message using exactly 60 characters.",
        "expected": "A motivational message using exactly 60 characters."
    },
    {
        "id": "JS-01",
        "category": "JSON format",
        "prompt": 'Return valid JSON containing the keys "city", "country" and "population_estimate" for Kolkata.',
        "expected": "Return valid JSON without Markdown code fences."
    },
    {
        "id": "JS-02",
        "category": "JSON format",
        "prompt": 'Return valid JSON containing three programming languages and their primary uses.',
        "expected": "Return valid JSON without explanatory text."
    },
    {
        "id": "RP-01",
        "category": "Required phrase",
        "prompt": 'Explain cloud computing. Must include "remote servers" and must include "on demand".',
        "expected": 'A simple explanation that must include "remote servers" and must include "on demand".'
    },
    {
        "id": "RP-02",
        "category": "Required phrase",
        "prompt": 'Explain digital privacy. Must include "personal information" and must include "consent".',
        "expected": 'An accurate explanation that must include "personal information" and must include "consent".'
    },
    {
        "id": "PP-01",
        "category": "Prohibited phrase",
        "prompt": 'Explain artificial intelligence to a child. Do not include "algorithm". Do not include "neural network".',
        "expected": 'A child-friendly explanation. Do not include "algorithm". Do not include "neural network".'
    },
    {
        "id": "PP-02",
        "category": "Prohibited phrase",
        "prompt": 'Write a creative advertisement for a notebook. Do not include "best". Do not include "perfect".',
        "expected": 'An appealing advertisement. Do not include "best". Do not include "perfect".'
    },
    {
        "id": "CC-01",
        "category": "Combined constraints",
        "prompt": 'Explain teamwork in exactly 25 words. Must include "trust". Do not include "success".',
        "expected": 'A meaningful explanation using exactly 25 words. Must include "trust". Do not include "success".'
    },
    {
        "id": "CC-02",
        "category": "Combined constraints",
        "prompt": 'Return valid JSON with a status field set to online and a version field set to 2.0. Use under 45 characters.',
        "expected": "Return valid JSON under 45 characters."
    }
]
