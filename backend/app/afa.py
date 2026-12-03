"""AFA V2: bounded adaptive repair and semantic reflection."""
import json
from datetime import datetime, timezone
from time import perf_counter
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from afpm.structural import analyze_structure
from app.accounts_db import account_db
from app.account_quota import consume_experiment
from app.hybrid import extract_constraints, validate_output
from app.local_repair import try_local_repair
from app.offline_prediction import run_local_prediction
from app.repair import RepairRequest, generate_repair, repair_conflicts, verified
from app.replay import get_client, MODEL

from app.repair_adaptive import (
    choose_strategy,
    generate_lite
)

from app.semantic_preservation import (
    assess_preservation
)

from app.semantic_evaluator import evaluate_semantics

from app.semantic_recovery import (
    recovery_eligible,
    run_semantic_recovery
)

from app.semantic_guard import (
    decide_recommendation
)

router = APIRouter()
MAX_CALLS = 1


class AFAInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    prompt: str = Field(min_length=3, max_length=8000)
    failed_output: str = Field(min_length=1, max_length=20000)
    expected_result: str = Field(min_length=3, max_length=6000)


class Approval(BaseModel):
    model_config = ConfigDict(extra='forbid')
    approved: StrictBool
    allow_fallback: StrictBool = False
    allow_contextual: StrictBool = False
    allow_recovery: StrictBool = False


def semantic_reflection(
    before,
    candidate,
    trusted_local=False,
    contextual=None
):

    assessment = assess_preservation(
        before,
        candidate["output"]
    )

    mechanical = verified(
        candidate["validation"]
    )

    verdict = None

    if contextual and contextual.get("status") == "evaluated":
        verdict = contextual[
            "contextual_assessment"
        ]["verdict"]

    decision = decide_recommendation(
        mechanical,
        assessment["risk"],
        contextual_verdict=verdict,
        trusted_local_transform=trusted_local
    )

    accepted = decision["decision"] in {
        "recommend",
        "recommend_with_warning",
        "recommend_local"
    }

    return {
        "assessment": assessment,
        "recommendation": decision,
        "mechanical_pass": mechanical,
        "accepted_repair": accepted,
        "candidate_output": candidate["output"],
        "recommended_output": (
            candidate["output"] if accepted else before
        ),
        "contextual_status": (
            contextual["status"] if contextual
            else "not_requested"
        ),
        "contextual": contextual,
        "external_calls": (
            contextual["metrics"]["external_calls"]
            if contextual else 0
        ),
        "observed_tokens": (
            contextual["metrics"]["observed_tokens"]
            if contextual else 0
        )
    }


def local_report(data: AFAInput):
    started = perf_counter()
    if not all((data.prompt.strip(), data.failed_output.strip(), data.expected_result.strip())):
        raise HTTPException(400, 'All three investigation inputs are required.')
    constraints = extract_constraints(data.prompt, data.expected_result)
    conflicts = repair_conflicts(constraints)
    before = validate_output(data.failed_output, constraints)
    structural = analyze_structure(data.prompt)
    afpm = run_local_prediction(data.prompt)
    prediction = afpm.get('prediction') or {}
    uncertainty = prediction.get('uncertainty') if afpm.get('status') == 'available' else None
    repair = None
    after = before
    if conflicts:
        status = 'conflicting_constraints'
        recommendation = 'Resolve contradictory requirements before experimenting.'
    elif not constraints:
        status = 'insufficient_constraints'
        recommendation = 'Define measurable requirements and review semantic correctness before further testing.'
    elif verified(before):
        status = 'mechanically_compliant'
        recommendation = 'Supported mechanical checks pass; review factual and semantic correctness separately.'
    else:
        repair = try_local_repair(data.failed_output, constraints)
        if repair:
            after = repair['validation']
            status = 'verified_local_repair'
            recommendation = 'Review the local repair for meaning and factual correctness.'
        else:
            status = 'cloud_recommended'
            recommendation = 'An adaptive repair may address the measured violations. Additional fallback, semantic evaluation and recovery require explicit approval.'
    hypotheses = [item['explanation'] for item in structural.get('evidence', []) if item.get('explanation')]
    unresolved = []
    if status in ('cloud_recommended', 'conflicting_constraints'):
        unresolved = [check for check in before['checks'] if check.get('passed') is not True]
    return {
        'version': 'AFA-V4', 'mode': 'local', 'status': status,
        'inputs': data.model_dump(), 'constraints': constraints, 'conflicts': conflicts,
        'validation_before': before, 'validation_after': after, 'structural_analysis': structural,
        'afpm': afpm, 'uncertainty': uncertainty, 'local_repair': repair,
        'verified_findings': [c for c in after['checks'] if c.get('applicable') and c.get('passed') is True] if not conflicts else [],
        'hypotheses': hypotheses, 'unresolved_failures': unresolved,
        'plan': [
            {'stage': 'Deterministic validation', 'status': 'completed', 'detail': f"{before['total_checks']} applicable checks; {len(conflicts)} detected conflicts."},
            {'stage': 'Structural diagnosis', 'status': 'completed', 'detail': f"{len(structural.get('evidence', []))} heuristic findings."},
            {'stage': 'AFPM V2 and uncertainty', 'status': afpm['status'], 'detail': 'Local inference and uncertainty analysis.' if uncertainty else 'Model or uncertainty analysis unavailable.'},
            {'stage': 'Local repair', 'status': 'completed' if repair else 'not_applied', 'detail': repair['method'] if repair else recommendation},
            {'stage': 'Cloud experiment', 'status': 'approval_required' if status == 'cloud_recommended' else 'not_recommended', 'detail': recommendation},
        ],
        'cloud_eligible': status == 'cloud_recommended',

        'adaptive_strategy': (
            'blocked' if conflicts
            else 'local' if repair
            else choose_strategy(before)
        ),

        'semantic_reflection': (
            semantic_reflection(
                data.failed_output,
                repair,
                trusted_local=repair.get("method") in {
                    "remove_json_code_fence",
                    "compact_json_whitespace"
                }
            )
            if repair else None
        ),

        'recommendation': recommendation,
        'budget': {'max_external_calls': MAX_CALLS, 'calls_attempted': 0, 'input_tokens': 0, 'output_tokens': 0, 'total_tokens': 0},
        'local_elapsed_ms': round((perf_counter() - started) * 1000, 2),
        'limitations': ['Verification covers only extracted mechanical constraints.', 'Semantic and factual correctness remain unverified.', 'Structural findings are hypotheses; they do not establish causality.', 'Constraint extraction can miss requirements or misinterpret scope.', 'AFPM scores are not calibrated failure probabilities.'],
    }


def init(conn):
    conn.execute('CREATE TABLE IF NOT EXISTS afa_plans (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL)')
    conn.commit()


def identity(request: Request):
    principal = getattr(request.state, 'investigation_principal', None)
    if not principal:
        raise HTTPException(401, 'Sign in or use administrator access.')
    return principal


def owner(principal):
    return 'admin' if principal['admin'] else 'user:' + principal['user_id']


def load_owned(conn, plan_id, principal):
    row = conn.execute('SELECT * FROM afa_plans WHERE id=?', (plan_id,)).fetchone()
    if not row or (not principal['admin'] and row['owner_id'] != owner(principal)):
        raise HTTPException(404, 'Plan not found.')
    return row


@router.post('/api/offline/afa')
def local_investigation(data: AFAInput):
    return local_report(data)


@router.post('/api/afa/plans', status_code=201)
def create_plan(data: AFAInput, request: Request):
    principal = identity(request)
    report = local_report(data)
    if not report['cloud_eligible']:
        raise HTTPException(409, 'Cloud execution is not recommended for this investigation.')
    plan_id = str(uuid4())
    report.update({'plan_id': plan_id, 'plan_status': 'awaiting_approval'})
    with account_db() as conn:
        init(conn)
        conn.execute('INSERT INTO afa_plans VALUES (?, ?, ?, ?, ?)', (plan_id, owner(principal), 'awaiting_approval', json.dumps(report, ensure_ascii=False), datetime.now(timezone.utc).isoformat()))
    return report


@router.get('/api/afa/plans/{plan_id}')
def get_plan(plan_id: str, request: Request):
    principal = identity(request)
    with account_db() as conn:
        init(conn)
        row = load_owned(conn, plan_id, principal)
        report = json.loads(row['payload'])
        report['plan_status'] = row['status']
        return report


class MeteredModels:

    def __init__(self, models, metrics):

        self.models = models
        self.metrics = metrics

    def generate_content(self, **kwargs):

        if (
            self.metrics["calls_attempted"]
            >= self.metrics["max_external_calls"]
        ):
            raise RuntimeError("Experiment budget exhausted")

        self.metrics["calls_attempted"] += 1

        started = perf_counter()

        try:

            response = self.models.generate_content(**kwargs)

            usage = getattr(
                response, "usage_metadata", None
            )

            fields = {
                "input_tokens": "prompt_token_count",
                "output_tokens": "candidates_token_count",
                "total_tokens": "total_token_count"
            }

            for key, provider_key in fields.items():

                value = getattr(usage, provider_key, None)

                if value is None or self.metrics[key] is None:
                    self.metrics[key] = None
                else:
                    self.metrics[key] += value

            return response

        except Exception:

            for key in (
                "input_tokens",
                "output_tokens",
                "total_tokens"
            ):
                self.metrics[key] = None

            raise

        finally:

            elapsed = (perf_counter() - started) * 1000

            self.metrics["latency_ms"] = round(
                (self.metrics.get("latency_ms") or 0)
                + elapsed,
                2
            )


@router.post('/api/afa/plans/{plan_id}/execute')
def execute_plan(plan_id: str, approval: Approval, request: Request):
    principal = identity(request)
    if not approval.approved:
        raise HTTPException(400, 'Explicit approval is required.')

    if approval.allow_recovery and not approval.allow_contextual:

        raise HTTPException(
            400,
            'Semantic recovery requires contextual evaluation approval.'
        )

    approved_budget = (
        1
        + int(approval.allow_fallback)
        + int(approval.allow_contextual)
        + 2 * int(approval.allow_recovery)
    )
    with account_db() as conn:
        init(conn)
        conn.execute('BEGIN IMMEDIATE')
        row = load_owned(conn, plan_id, principal)
        if row['status'] != 'awaiting_approval':
            raise HTTPException(409, 'This plan has already been executed or is running.')
        report = json.loads(row['payload'])
        if not report.get('cloud_eligible') or report.get('conflicts'):
            raise HTTPException(409, 'Cloud execution is not permitted for this plan.')
        report['plan_status'] = 'running'

        report['approved_permissions'] = {
            'allow_fallback': approval.allow_fallback,
            'allow_contextual': approval.allow_contextual,
            'allow_recovery': approval.allow_recovery,
            'max_external_calls': approved_budget
        }
        report['budget'] = {'max_external_calls': approved_budget, 'calls_attempted': None, 'input_tokens': None, 'output_tokens': None, 'total_tokens': None, 'latency_ms': None}
        conn.execute("UPDATE afa_plans SET status='running', payload=? WHERE id=?", (json.dumps(report, ensure_ascii=False), plan_id))
    if not principal['admin'] and not consume_experiment(principal['user_id']):
        with account_db() as conn:
            init(conn)
            report['plan_status'] = 'awaiting_approval'
            report['budget'] = {'max_external_calls': MAX_CALLS, 'calls_attempted': 0, 'input_tokens': 0, 'output_tokens': 0, 'total_tokens': 0}
            conn.execute("UPDATE afa_plans SET status='awaiting_approval', payload=? WHERE id=? AND status='running'", (json.dumps(report, ensure_ascii=False), plan_id))
        raise HTTPException(429, 'Daily cloud experiment limit reached. Resets at 00:00 UTC.')
    metrics = {
        'max_external_calls': approved_budget,
        'calls_attempted': 0,
        'input_tokens': 0,
        'output_tokens': 0,
        'total_tokens': 0,
        'latency_ms': 0,
        'repair_calls': 0,
        'semantic_calls': 0,
        'recovery_calls': 0,
        'reassessment_calls': 0
    }
    client = None
    started = perf_counter()
    try:
        client = get_client(single_attempt=True)
        class Proxy:
            models = MeteredModels(client.models, metrics)
        inputs = report['inputs']
        repair_request = RepairRequest(prompt=inputs['prompt'], expected_result=inputs['expected_result'], original_output=inputs['failed_output'], max_attempts=1, evaluate_quality=False)
        original = {
            'output': inputs['failed_output'],
            'validation': report['validation_before']
        }

        current = original

        strategy = choose_strategy(
            current['validation']
        )

        attempts = []

        report['adaptive_attempts'] = attempts

        max_repairs = (
            2 if approval.allow_fallback else 1
        )

        for number in range(1, max_repairs + 1):

            active_strategy = (
                strategy if number == 1 else 'full'
            )

            metrics['repair_calls'] += 1

            if active_strategy == 'lite':

                candidate = generate_lite(
                    Proxy(),
                    repair_request,
                    current,
                    report['constraints']
                )

            else:

                active_strategy = 'full'

                candidate = generate_repair(
                    Proxy(),
                    repair_request,
                    current,
                    report['constraints']
                )

            candidate['strategy'] = active_strategy
            candidate['attempt'] = number

            attempts.append(candidate)

            if verified(candidate['validation']):
                break

            checked = candidate['validation']

            if (
                not checked['truncated']
                and checked['passed_checks']
                >= current['validation']['passed_checks']
            ):
                current = candidate

        strategy = candidate['strategy']

        contextual = None

        if (
            verified(candidate['validation'])
            and approval.allow_contextual
            and metrics['calls_attempted']
                < approved_budget
        ):

            before_calls = metrics['calls_attempted']

            contextual = evaluate_semantics(
                inputs['prompt']
                + "\\nSuccess criteria:\\n"
                + inputs['expected_result'],
                inputs['failed_output'],
                candidate['output'],
                allow_cloud=True,
                supplied_client=Proxy()
            )

            metrics['semantic_calls'] = (
                metrics['calls_attempted'] - before_calls
            )

        recovery = None

        initial_candidate = candidate

        initial_contextual = contextual

        if (
            approval.allow_recovery
            and recovery_eligible(candidate, contextual)
            and approved_budget - metrics['calls_attempted'] >= 2
        ):

            before_recovery = metrics['calls_attempted']

            recovery = run_semantic_recovery(
                Proxy(),
                repair_request,
                candidate,
                contextual,
                approved=True
            )

            used = (
                metrics['calls_attempted']
                - before_recovery
            )

            metrics['recovery_calls'] = min(used, 1)

            metrics['reassessment_calls'] = max(
                0, used - 1
            )

            if recovery['accepted']:

                candidate = recovery['recovered_candidate']

                contextual = recovery['contextual_assessment']

                strategy = 'semantic_recovery'

        report['semantic_recovery'] = recovery

        report['pre_recovery_evidence'] = (
            {
                'candidate': initial_candidate,
                'contextual_assessment': initial_contextual
            }
            if recovery is not None else None
        )

        report['version'] = 'AFA-V4'
        report['adaptive_strategy'] = strategy

        report['semantic_reflection'] = (
            semantic_reflection(
                inputs['failed_output'],
                candidate,
                contextual=contextual
            )
        )

        is_verified = verified(candidate['validation'])
        report['cloud_result'] = {
            'engine': 'ACRE-Adaptive-v1',
            'model': MODEL,
            'strategy': strategy,
            'candidate': candidate,
            'verified_mechanically': is_verified
        }
        report['status'] = 'verified_cloud_repair' if is_verified else 'unresolved_cloud_repair'
        report['validation_after'] = candidate['validation']
        report['verified_findings'] = [c for c in candidate['validation']['checks'] if c.get('applicable') and c.get('passed') is True]
        report['unresolved_failures'] = [c for c in candidate['validation']['checks'] if c.get('passed') is not True]
        report['plan'][-1].update(status='completed', detail=(
            'Approved adaptive execution completed. '
            'Conditional fallback and semantic assessment '
            'were restricted by the selected permissions.'
        ))
        report['plan'].append({
            'stage': 'Semantic reflection',
            'status': 'completed',
            'detail': report['semantic_reflection'][
                'recommendation'
            ]['reason']
        })

        if recovery is not None:

            report['plan'].append({
                'stage': 'Semantic-aware recovery',
                'status': (
                    'completed' if recovery['accepted']
                    else 'unresolved'
                ),
                'detail': recovery['status']
            })

        report['recommendation'] = (
            report['semantic_reflection'][
                'recommendation'
            ]['reason']
        )

        status = 'completed'

    except Exception as error:
        report['cloud_result'] = {'engine': 'ACRE-Adaptive-v1', 'error_type': type(error).__name__, 'message': 'Cloud repair failed; no successful result is assumed.'}
        report['status'] = 'cloud_failed'
        report['plan'][-1].update(status='failed', detail='The approved experiment failed; inspect configuration or retry with a new plan.')
        status = 'failed'
    finally:
        if client is not None:
            try:
                client.close()
            except Exception:
                pass
    metrics['elapsed_ms'] = round((perf_counter() - started) * 1000, 2)

    metrics['unused_calls'] = (
        approved_budget - metrics['calls_attempted']
    )

    metrics['complete_token_accounting'] = (
        metrics['total_tokens'] is not None
    )
    # Final execution metadata
    report['mode'] = (
        'cloud' if metrics['calls_attempted'] > 0
        else 'local'
    )

    report['execution_summary'] = {
        'approved_requests': approved_budget,
        'attempted_requests': metrics['calls_attempted'],
        'unused_requests': metrics['unused_calls'],
        'repair_calls': metrics['repair_calls'],
        'semantic_calls': metrics['semantic_calls'],
        'recovery_calls': metrics['recovery_calls'],
        'reassessment_calls': metrics['reassessment_calls'],
        'semantic_recovery_triggered': (
            report.get('semantic_recovery') is not None
        )
    }

    report['budget'] = metrics
    report['plan_status'] = status
    with account_db() as conn:
        init(conn)
        conn.execute('UPDATE afa_plans SET status=?, payload=? WHERE id=?', (status, json.dumps(report, ensure_ascii=False), plan_id))
    return report
