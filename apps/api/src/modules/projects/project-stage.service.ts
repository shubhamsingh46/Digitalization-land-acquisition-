import { Project } from "../../models/project.model.js";
import { legacyProjectStage, type WorkflowStageKey } from "../workflow/workflow.types.js";

/** Keeps the legacy project summary stage synchronized with its workflow state. */
export const projectStageService = {
  async syncWorkflowStage(projectId: string, stageKey: WorkflowStageKey | null) {
    await Project.updateOne(
      { _id: projectId },
      {
        $set: {
          currentAcquisitionStage: stageKey ? legacyProjectStage(stageKey) : "completed",
          ...(stageKey ? {} : { projectStatus: "completed" }),
        },
      },
    );
  },
};
