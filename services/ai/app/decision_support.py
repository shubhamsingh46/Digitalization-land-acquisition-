from __future__ import annotations

from app.ml.predictor import predict_delay
from app.schemas import ProjectDecisionContext


def build_decision_support(context: ProjectDecisionContext, model_bundle: dict) -> dict:
    features = context.delay_features.model_dump()
    prediction = predict_delay(model_bundle, features)
    bottlenecks: list[dict[str, str]] = []
    actions: list[dict[str, str]] = []

    if features["pending_approvals"] > 0:
        count = features["pending_approvals"]
        bottlenecks.append({"area": "approvals", "evidence": f"{count} approvals are pending."})
        actions.append({"action": "Review the pending approval queue and assign responsible reviewers.", "basis": f"The supplied project context reports {count} pending approvals."})
    if features["compensation_completion_percent"] < 100:
        percent = features["compensation_completion_percent"]
        bottlenecks.append({"area": "compensation", "evidence": f"Assessment completion is {percent}%."})
        actions.append({"action": "Check the remaining compensation assessments for missing evidence or owner verification.", "basis": f"The supplied completion value is {percent}%."})
    if features["documentation_completion_percent"] < 100:
        percent = features["documentation_completion_percent"]
        bottlenecks.append({"area": "documentation", "evidence": f"Verified document completion is {percent}%."})
        actions.append({"action": "Review documents awaiting verification and list any missing supporting records.", "basis": f"The supplied verified-document value is {percent}%."})
    if features["workflow_stages_pending"] >= 3:
        stages = features["workflow_stages_pending"]
        bottlenecks.append({"area": "workflow", "evidence": f"{stages} workflow stages are marked pending."})
        actions.append({"action": "Confirm stage ownership, dependencies, and the next human decision date.", "basis": f"The supplied context reports {stages} pending stages."})
    if not actions:
        actions.append({"action": "Continue routine monitoring and keep project status evidence current.", "basis": "No pending approvals or incomplete tracked work were supplied."})

    return {
        "project_summary": (
            f"{context.project_name} ({context.project_identifier}) is an {context.project_status.replace('_', ' ')} "
            f"{context.delay_features.project_type} project in {context.district}, {context.state}; "
            f"current stage: {context.current_stage}."
        ),
        "delay_assessment": prediction,
        "bottlenecks": bottlenecks,
        "suggested_actions": actions,
        "review_notice": "Advisory decision support only. A human reviewer must verify source records and applicable rules before acting.",
        "synthetic_model_notice": "The delay model is trained on generated demonstration data and is not validated for real projects.",
    }
