import { proxyActivities, sleep, defineSignal, defineQuery, setHandler } from '@temporalio/workflow';
// Only import the activity types
import type * as activities from './activities';
import type { EmailData, EmailResult } from './activities';

const {
  greet,
  validateEmail,
  validateEmailData,
  sendWelcomeEmail,
  sendReminderEmail,
  sendDripEmail,
  logEmailActivity,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 3,
    initialInterval: '30s',
    maximumInterval: '5m',
  },
});

// Workflow signals and queries
export const cancelWorkflowSignal = defineSignal('cancelWorkflow');
export const getWorkflowStatusQuery = defineQuery<string>('getWorkflowStatus');

export interface WelcomeWorkflowParams {
  emailData: EmailData;
  sendReminder?: boolean;
  reminderDelayHours?: number;
}

export interface DripCampaignParams {
  emailData: EmailData;
  steps?: number[];
  delaysBetweenSteps?: string[]; // e.g., ['1 day', '2 days', '4 days']
}

/** Original simple workflow for backward compatibility */
export async function example(name: string): Promise<string> {
  return await greet(name);
}

/** Welcome email workflow with optional reminder */
export async function welcomeEmailWorkflow(params: WelcomeWorkflowParams): Promise<EmailResult[]> {
  let workflowStatus = 'starting';
  let isCancelled = false;
  const results: EmailResult[] = [];

  // Set up signal and query handlers
  setHandler(cancelWorkflowSignal, () => {
    isCancelled = true;
    workflowStatus = 'cancelled';
  });
  
  setHandler(getWorkflowStatusQuery, () => workflowStatus);

  try {
    workflowStatus = 'validating email';
    
    // Validate email first
    const isValid = await validateEmail(params.emailData.to);
    if (!isValid) {
      const errorResult = { success: false, error: 'Invalid email address' };
      await logEmailActivity(params.emailData.to, 'validation_failed', errorResult);
      return [errorResult];
    }

    if (isCancelled) {
      workflowStatus = 'cancelled';
      return [{ success: false, error: 'Workflow cancelled' }];
    }

    workflowStatus = 'sending welcome email';
    
    // Send welcome email
    const welcomeResult = await sendWelcomeEmail(params.emailData);
    results.push(welcomeResult);
    await logEmailActivity(params.emailData.to, 'welcome_email', welcomeResult);

    if (!welcomeResult.success) {
      workflowStatus = 'failed';
      return results;
    }

    // Send reminder if requested and welcome was successful
    if (params.sendReminder && !isCancelled) {
      const delayHours = params.reminderDelayHours || 24;
      workflowStatus = `waiting ${delayHours} hours for reminder`;
      
      // Wait for the specified delay
      await sleep(`${delayHours} hours`);

      if (!isCancelled) {
        workflowStatus = 'sending reminder email';
        const reminderResult = await sendReminderEmail(params.emailData);
        results.push(reminderResult);
        await logEmailActivity(params.emailData.to, 'reminder_email', reminderResult);
      }
    }

    workflowStatus = isCancelled ? 'cancelled' : 'completed';
    return results;

  } catch (error) {
    workflowStatus = 'error';
    const errorResult = { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    };
    await logEmailActivity(params.emailData.to, 'workflow_error', errorResult);
    return [errorResult];
  }
}

/** Drip email campaign workflow */
export async function dripCampaignWorkflow(params: DripCampaignParams): Promise<EmailResult[]> {
  let workflowStatus = 'starting';
  let isCancelled = false;
  const results: EmailResult[] = [];

  // Default configuration
  const steps = params.steps || [1, 2, 3];
  const delays = params.delaysBetweenSteps || ['1 day', '2 days', '4 days'];

  // Set up signal and query handlers
  setHandler(cancelWorkflowSignal, () => {
    isCancelled = true;
    workflowStatus = 'cancelled';
  });
  
  setHandler(getWorkflowStatusQuery, () => workflowStatus);

  try {
    workflowStatus = 'validating email';
    
    // Validate email first
    const isValid = await validateEmail(params.emailData.to);
    if (!isValid) {
      const errorResult = { success: false, error: 'Invalid email address' };
      await logEmailActivity(params.emailData.to, 'validation_failed', errorResult);
      return [errorResult];
    }

    // Send each step of the drip campaign
    for (let i = 0; i < steps.length; i++) {
      if (isCancelled) {
        workflowStatus = 'cancelled';
        break;
      }

      const step = steps[i];
      workflowStatus = `sending drip email step ${step}`;

      const result = await sendDripEmail(params.emailData, step);
      results.push(result);
      await logEmailActivity(params.emailData.to, `drip_step_${step}`, result);

      // If this step failed, stop the campaign
      if (!result.success) {
        workflowStatus = `failed at step ${step}`;
        break;
      }

      // Wait before next step (except for the last step)
      if (i < steps.length - 1 && !isCancelled) {
        const delay = delays[i] || '1 day';
        workflowStatus = `waiting ${delay} before step ${steps[i + 1]}`;
        await sleep(delay);
      }
    }

    workflowStatus = isCancelled ? 'cancelled' : 'completed';
    return results;

  } catch (error) {
    workflowStatus = 'error';
    const errorResult = { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    };
    await logEmailActivity(params.emailData.to, 'campaign_error', errorResult);
    return [errorResult];
  }
}

/** Advanced workflow: User onboarding with conditional logic */
export async function userOnboardingWorkflow(params: WelcomeWorkflowParams): Promise<EmailResult[]> {
  let workflowStatus = 'starting onboarding';
  let isCancelled = false;
  const results: EmailResult[] = [];

  setHandler(cancelWorkflowSignal, () => {
    isCancelled = true;
    workflowStatus = 'cancelled';
  });
  
  setHandler(getWorkflowStatusQuery, () => workflowStatus);

  try {
    // Step 1: Send welcome email
    workflowStatus = 'sending welcome email';
    const welcomeResult = await sendWelcomeEmail(params.emailData);
    results.push(welcomeResult);
    await logEmailActivity(params.emailData.to, 'onboarding_welcome', welcomeResult);

    if (!welcomeResult.success || isCancelled) {
      return results;
    }

    // Step 2: Wait 24 hours, then send first drip email
    workflowStatus = 'waiting 1 day for first drip';
    await sleep('1 day');

    if (!isCancelled) {
      workflowStatus = 'sending onboarding day 1';
      const drip1Result = await sendDripEmail(params.emailData, 1);
      results.push(drip1Result);
      await logEmailActivity(params.emailData.to, 'onboarding_day1', drip1Result);
    }

    // Step 3: Wait 2 more days, then send tips email
    if (!isCancelled) {
      workflowStatus = 'waiting 2 days for tips email';
      await sleep('2 days');

      if (!isCancelled) {
        workflowStatus = 'sending tips email';
        const drip2Result = await sendDripEmail(params.emailData, 2);
        results.push(drip2Result);
        await logEmailActivity(params.emailData.to, 'onboarding_tips', drip2Result);
      }
    }

    // Step 4: Wait 4 more days, then send community email
    if (!isCancelled) {
      workflowStatus = 'waiting 4 days for community email';
      await sleep('4 days');

      if (!isCancelled) {
        workflowStatus = 'sending community email';
        const drip3Result = await sendDripEmail(params.emailData, 3);
        results.push(drip3Result);
        await logEmailActivity(params.emailData.to, 'onboarding_community', drip3Result);
      }
    }

    workflowStatus = isCancelled ? 'cancelled' : 'completed';
    return results;

  } catch (error) {
    workflowStatus = 'error';
    const errorResult = { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    };
    await logEmailActivity(params.emailData.to, 'onboarding_error', errorResult);
    return [errorResult];
  }
}
