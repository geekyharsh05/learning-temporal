import { TestWorkflowEnvironment } from '@temporalio/testing';
import { before, describe, it, after } from 'mocha';
import { Worker } from '@temporalio/worker';
import { 
  welcomeEmailWorkflow, 
  dripCampaignWorkflow, 
  userOnboardingWorkflow,
  cancelWorkflowSignal,
  getWorkflowStatusQuery 
} from '../workflows';
import type { WelcomeWorkflowParams, DripCampaignParams } from '../workflows';
import type { EmailResult } from '../activities';
import assert from 'assert';

describe('Email Workflows', () => {
  let testEnv: TestWorkflowEnvironment;

  before(async () => {
    testEnv = await TestWorkflowEnvironment.createLocal();
  });

  after(async () => {
    await testEnv?.teardown();
  });

  // Mock activities that return successful results
  const mockActivities = {
    validateEmail: async () => true,
    validateEmailData: async (emailData: any) => ({ 
      valid: true, 
      data: emailData 
    }),
    sendWelcomeEmail: async (): Promise<EmailResult> => ({ 
      success: true, 
      messageId: 'mock-welcome-123' 
    }),
    sendReminderEmail: async (): Promise<EmailResult> => ({ 
      success: true, 
      messageId: 'mock-reminder-123' 
    }),
    sendDripEmail: async (emailData: any, step: number): Promise<EmailResult> => ({ 
      success: true, 
      messageId: `mock-drip-${step}-123` 
    }),
    logEmailActivity: async () => {},
    greet: async (name: string) => `Hello, ${name}!`,
  };

  const sampleEmailData = {
    to: 'test@example.com',
    name: 'Test User',
    setupUrl: 'https://example.com/setup'
  };

  describe('welcomeEmailWorkflow', () => {
    it('should send welcome email without reminder', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-welcome';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
        sendReminder: false,
      };

      const result = await worker.runUntil(
        client.workflow.execute(welcomeEmailWorkflow, {
          args: [params],
          workflowId: 'test-welcome-no-reminder',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 1);
      assert.strictEqual(result[0].success, true);
      assert.strictEqual(result[0].messageId, 'mock-welcome-123');
    });

    it('should send welcome email with reminder', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-welcome-reminder';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
        sendReminder: true,
        reminderDelayHours: 0.001, // Very short delay for testing
      };

      const result = await worker.runUntil(
        client.workflow.execute(welcomeEmailWorkflow, {
          args: [params],
          workflowId: 'test-welcome-with-reminder',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 2);
      assert.strictEqual(result[0].success, true); // Welcome email
      assert.strictEqual(result[1].success, true); // Reminder email
    });

    it('should handle email validation failure', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-validation-fail';

      const failingActivities = {
        ...mockActivities,
        validateEmail: async () => false,
        validateEmailData: async () => ({ 
          valid: false, 
          error: 'Invalid email address' 
        }),
      };

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: failingActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
      };

      const result = await worker.runUntil(
        client.workflow.execute(welcomeEmailWorkflow, {
          args: [params],
          workflowId: 'test-validation-fail',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 1);
      assert.strictEqual(result[0].success, false);
      assert(result[0].error?.includes('Invalid email address'));
    });

    it('should support workflow signals and queries', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-signals';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
        sendReminder: true,
        reminderDelayHours: 1, // 1 hour delay
      };

      const handle = await client.workflow.start(welcomeEmailWorkflow, {
        args: [params],
        workflowId: 'test-signals',
        taskQueue,
      });

      // Query the workflow status
      const status = await handle.query(getWorkflowStatusQuery);
      assert.strictEqual(typeof status, 'string');

      // Cancel the workflow
      await handle.signal(cancelWorkflowSignal);

      const result = await worker.runUntil(handle.result());
      
      // Should have at least the welcome email sent before cancellation
      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length >= 1, true);
    });
  });

  describe('dripCampaignWorkflow', () => {
    it('should send all drip emails in sequence', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-drip';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: DripCampaignParams = {
        emailData: sampleEmailData,
        steps: [1, 2, 3],
        delaysBetweenSteps: ['1ms', '1ms'], // Very short delays for testing
      };

      const result = await worker.runUntil(
        client.workflow.execute(dripCampaignWorkflow, {
          args: [params],
          workflowId: 'test-drip-campaign',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 3);
      
      // Check each email was sent successfully
      result.forEach((emailResult, index) => {
        assert.strictEqual(emailResult.success, true);
        assert.strictEqual(emailResult.messageId, `mock-drip-${index + 1}-123`);
      });
    });

    it('should stop campaign if an email fails', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-drip-fail';

      const failingActivities = {
        ...mockActivities,
        sendDripEmail: async (emailData: any, step: number): Promise<EmailResult> => {
          if (step === 2) {
            return { success: false, error: 'Email service unavailable' };
          }
          return { success: true, messageId: `mock-drip-${step}-123` };
        },
      };

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: failingActivities,
      });

      const params: DripCampaignParams = {
        emailData: sampleEmailData,
        steps: [1, 2, 3],
        delaysBetweenSteps: ['1ms', '1ms'],
      };

      const result = await worker.runUntil(
        client.workflow.execute(dripCampaignWorkflow, {
          args: [params],
          workflowId: 'test-drip-fail',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 2); // Only first two emails attempted
      assert.strictEqual(result[0].success, true);
      assert.strictEqual(result[1].success, false);
    });

    it('should handle cancellation mid-campaign', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-drip-cancel';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: DripCampaignParams = {
        emailData: sampleEmailData,
        steps: [1, 2, 3],
        delaysBetweenSteps: ['100ms', '100ms'],
      };

      const handle = await client.workflow.start(dripCampaignWorkflow, {
        args: [params],
        workflowId: 'test-drip-cancel',
        taskQueue,
      });

      // Let the first email send, then cancel
      await new Promise(resolve => setTimeout(resolve, 50));
      await handle.signal(cancelWorkflowSignal);

      const result = await worker.runUntil(handle.result());
      
      assert.strictEqual(Array.isArray(result), true);
      // Should have sent at least the first email before cancellation
      assert.strictEqual(result.length >= 1, true);
    });
  });

  describe('userOnboardingWorkflow', () => {
    it('should complete full onboarding sequence', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-onboarding';

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: mockActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
      };

      // Use very short delays for testing
      const result = await worker.runUntil(
        client.workflow.execute(userOnboardingWorkflow, {
          args: [params],
          workflowId: 'test-onboarding',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 4); // Welcome + 3 drip emails
      
      // All emails should be successful
      result.forEach((emailResult) => {
        assert.strictEqual(emailResult.success, true);
      });
    });

    it('should handle failure in welcome email', async () => {
      const { client, nativeConnection } = testEnv;
      const taskQueue = 'test-onboarding-fail';

      const failingActivities = {
        ...mockActivities,
        sendWelcomeEmail: async (): Promise<EmailResult> => ({ 
          success: false, 
          error: 'Welcome email failed' 
        }),
      };

      const worker = await Worker.create({
        connection: nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../workflows'),
        activities: failingActivities,
      });

      const params: WelcomeWorkflowParams = {
        emailData: sampleEmailData,
      };

      const result = await worker.runUntil(
        client.workflow.execute(userOnboardingWorkflow, {
          args: [params],
          workflowId: 'test-onboarding-fail',
          taskQueue,
        }),
      );

      assert.strictEqual(Array.isArray(result), true);
      assert.strictEqual(result.length, 1); // Only welcome email attempted
      assert.strictEqual(result[0].success, false);
    });
  });
});
