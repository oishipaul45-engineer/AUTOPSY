import unittest

from unittest.mock import patch

import test_afa as fixtures

from app.account_quota import usage_status


class AFAExecutionSecurityTests(unittest.TestCase):

    setUp = fixtures.AFATests.setUp
    tearDown = fixtures.AFATests.tearDown
    headers = fixtures.AFATests.headers
    make_plan = fixtures.AFATests.make_plan

    def execute(self, plan, payload, token=None):

        return self.client.post(
            "/api/afa/plans/" + plan + "/execute",
            json=payload,
            headers=self.headers(
                token if token is not None else self.alice
            )
        )

    def permissions(self):

        return {
            "approved": True,
            "allow_fallback": True,
            "allow_contextual": True,
            "allow_recovery": True
        }

    def test_recovery_without_contextual_approval_rejected(self):

        plan = self.make_plan()

        with patch("app.afa.get_client") as provider:

            response = self.execute(
                plan,
                {
                    "approved": True,
                    "allow_contextual": False,
                    "allow_recovery": True
                }
            )

        self.assertEqual(response.status_code, 400)
        provider.assert_not_called()

    def test_extended_permissions_require_approval(self):

        plan = self.make_plan()

        payload = self.permissions()
        payload["approved"] = False

        with patch("app.afa.get_client") as provider:

            response = self.execute(plan, payload)

        self.assertEqual(response.status_code, 400)
        provider.assert_not_called()

    def test_cross_account_recovery_execution_blocked(self):

        plan = self.make_plan()

        with patch("app.afa.get_client") as provider:

            response = self.execute(
                plan,
                self.permissions(),
                token=self.bob
            )

        self.assertEqual(response.status_code, 404)
        provider.assert_not_called()

    def test_anonymous_extended_execution_blocked(self):

        plan = self.make_plan()

        with patch("app.afa.get_client") as provider:

            response = self.client.post(
                "/api/afa/plans/" + plan + "/execute",
                json=self.permissions()
            )

        self.assertEqual(response.status_code, 401)
        provider.assert_not_called()

    def test_arbitrary_budget_rejected(self):

        plan = self.make_plan()

        payload = self.permissions()
        payload["max_external_calls"] = 1000

        with patch("app.afa.get_client") as provider:

            response = self.execute(plan, payload)

        self.assertEqual(response.status_code, 422)
        provider.assert_not_called()

    def test_integer_recovery_permission_rejected(self):

        plan = self.make_plan()

        payload = self.permissions()
        payload["allow_recovery"] = 1

        with patch("app.afa.get_client") as provider:

            response = self.execute(plan, payload)

        self.assertEqual(response.status_code, 422)
        provider.assert_not_called()

    def test_invalid_permission_does_not_consume_quota(self):

        plan = self.make_plan()

        self.execute(
            plan,
            {
                "approved": True,
                "allow_recovery": True
            }
        )

        self.assertEqual(
            usage_status("alice")["used"],
            0
        )

    def test_extended_plan_respects_exhausted_quota(self):

        plan = self.make_plan()

        with patch(
            "app.afa.consume_experiment",
            return_value=False
        ), patch("app.afa.get_client") as provider:

            response = self.execute(
                plan,
                self.permissions()
            )

        self.assertEqual(response.status_code, 429)
        provider.assert_not_called()

    def test_rejected_approval_preserves_pending_plan(self):

        plan = self.make_plan()

        self.execute(
            plan,
            {
                "approved": True,
                "allow_recovery": True
            }
        )

        response = self.client.get(
            "/api/afa/plans/" + plan,
            headers=self.headers(self.alice)
        )

        self.assertEqual(
            response.json()["plan_status"],
            "awaiting_approval"
        )

    def test_unknown_plan_never_calls_provider(self):

        with patch("app.afa.get_client") as provider:

            response = self.execute(
                "nonexistent-plan",
                self.permissions()
            )

        self.assertEqual(response.status_code, 404)
        provider.assert_not_called()


if __name__ == "__main__":
    unittest.main()
