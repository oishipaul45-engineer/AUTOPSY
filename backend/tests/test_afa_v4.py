import unittest

from app.afa import Approval
from pydantic import ValidationError


class AFAV4Tests(unittest.TestCase):

    def test_recovery_disabled_by_default(self):

        approval = Approval(approved=True)

        self.assertFalse(approval.allow_recovery)

    def test_explicit_recovery_permission(self):

        approval = Approval(
            approved=True,
            allow_contextual=True,
            allow_recovery=True
        )

        self.assertTrue(approval.allow_recovery)

    def test_recovery_requires_strict_boolean(self):

        with self.assertRaises(ValidationError):

            Approval(
                approved=True,
                allow_recovery="true"
            )

    def test_legacy_approval_unchanged(self):

        approval = Approval(approved=True)

        self.assertFalse(approval.allow_fallback)
        self.assertFalse(approval.allow_contextual)
        self.assertFalse(approval.allow_recovery)


if __name__ == "__main__":
    unittest.main()
