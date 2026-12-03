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

