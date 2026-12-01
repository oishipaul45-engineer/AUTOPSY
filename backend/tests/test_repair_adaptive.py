import unittest

from unittest.mock import patch, MagicMock

from app.repair import RepairRequest
from app.hybrid import extract_constraints, validate_output

from app.repair_adaptive import (
    choose_strategy,
    run_adaptive
)


def request(prompt, output, attempts=2):

    return RepairRequest(
        prompt=prompt,
        expected_result=prompt,
        original_output=output,
        max_attempts=attempts,
        evaluate_quality=False
    )
