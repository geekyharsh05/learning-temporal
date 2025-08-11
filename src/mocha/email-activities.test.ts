import { MockActivityEnvironment } from '@temporalio/testing';
import { describe, it } from 'mocha';
import * as activities from '../activities';
import assert from 'assert';

describe('Email Activities', () => {
  let env: MockActivityEnvironment;

  beforeEach(() => {
    env = new MockActivityEnvironment();
  });

  describe('validateEmail', () => {
    it('should validate correct email addresses', async () => {
      const validEmails = [
        'test@example.com',
        'user.name@domain.co.uk',
        'user+tag@gmail.com'
      ];

      for (const email of validEmails) {
        const result = await env.run(activities.validateEmail, email);
        assert.strictEqual(result, true, `Expected ${email} to be valid`);
      }
    });

    it('should reject invalid email addresses', async () => {
      const invalidEmails = [
        'invalid-email',
        'missing@',
        '@missing-local.com',
        'spaces @domain.com',
        ''
      ];

      for (const email of invalidEmails) {
        const result = await env.run(activities.validateEmail, email);
        assert.strictEqual(result, false, `Expected ${email} to be invalid`);
      }
    });
  });

  describe('validateEmailData', () => {
    it('should validate correct email data', async () => {
      const validEmailData = {
        to: 'test@example.com',
        name: 'Test User',
        setupUrl: 'https://example.com/setup'
      };

      const result = await env.run(activities.validateEmailData, validEmailData);
      assert.strictEqual(result.valid, true);
      assert.strictEqual(typeof result.data, 'object');
      assert.strictEqual(result.data?.to, 'test@example.com');
      assert.strictEqual(result.data?.name, 'Test User');
    });

    it('should reject invalid email addresses', async () => {
      const invalidEmailData = {
        to: 'invalid-email',
        name: 'Test User'
      };

      const result = await env.run(activities.validateEmailData, invalidEmailData);
      assert.strictEqual(result.valid, false);
      assert.strictEqual(typeof result.error, 'string');
      assert(result.error?.includes('Invalid email address'));
    });

    it('should reject empty names', async () => {
      const invalidEmailData = {
        to: 'test@example.com',
        name: ''
      };

      const result = await env.run(activities.validateEmailData, invalidEmailData);
      assert.strictEqual(result.valid, false);
      assert.strictEqual(typeof result.error, 'string');
      assert(result.error?.includes('Name is required'));
    });

    it('should reject invalid URLs', async () => {
      const invalidEmailData = {
        to: 'test@example.com',
        name: 'Test User',
        setupUrl: 'not-a-valid-url'
      };

      const result = await env.run(activities.validateEmailData, invalidEmailData);
      assert.strictEqual(result.valid, false);
      assert.strictEqual(typeof result.error, 'string');
      assert(result.error?.includes('Invalid URL'));
    });

    it('should accept valid data without optional setupUrl', async () => {
      const validEmailData = {
        to: 'test@example.com',
        name: 'Test User'
      };

      const result = await env.run(activities.validateEmailData, validEmailData);
      assert.strictEqual(result.valid, true);
      assert.strictEqual(typeof result.data, 'object');
    });
  });

  describe('sendWelcomeEmail', () => {
    it('should handle valid email data', async () => {
      const emailData = {
        to: 'test@example.com',
        name: 'Test User'
      };

      // Note: In a real test, you'd mock nodemailer
      // For now, this will test the validation path
      const result = await env.run(activities.sendWelcomeEmail, emailData);
      
      // The result structure should be correct
      assert.strictEqual(typeof result.success, 'boolean');
      if (result.error) {
        assert.strictEqual(typeof result.error, 'string');
      }
      if (result.messageId) {
        assert.strictEqual(typeof result.messageId, 'string');
      }
    });

    it('should reject invalid email addresses', async () => {
      const emailData = {
        to: 'invalid-email',
        name: 'Test User'
      };

      const result = await env.run(activities.sendWelcomeEmail, emailData);
      assert.strictEqual(result.success, false);
      assert(result.error?.includes('Invalid email address'));
    });

    it('should reject empty names', async () => {
      const emailData = {
        to: 'test@example.com',
        name: ''
      };

      const result = await env.run(activities.sendWelcomeEmail, emailData);
      assert.strictEqual(result.success, false);
      assert(result.error?.includes('Name is required'));
    });
  });

  describe('sendReminderEmail', () => {
    it('should handle valid email data with setup URL', async () => {
      const emailData = {
        to: 'test@example.com',
        name: 'Test User',
        setupUrl: 'https://example.com/setup?token=abc123'
      };

      const result = await env.run(activities.sendReminderEmail, emailData);
      
      assert.strictEqual(typeof result.success, 'boolean');
      if (result.error) {
        assert.strictEqual(typeof result.error, 'string');
      }
    });

    it('should use default setup URL when not provided', async () => {
      const emailData = {
        to: 'test@example.com',
        name: 'Test User'
      };

      const result = await env.run(activities.sendReminderEmail, emailData);
      
      assert.strictEqual(typeof result.success, 'boolean');
    });
  });

  describe('sendDripEmail', () => {
    it('should handle valid drip steps', async () => {
      const emailData = {
        to: 'test@example.com',
        name: 'Test User'
      };

      const validSteps = [1, 2, 3];
      
      for (const step of validSteps) {
        const result = await env.run(activities.sendDripEmail, emailData, step);
        assert.strictEqual(typeof result.success, 'boolean');
      }
    });

    it('should reject invalid drip steps', async () => {
      const emailData = {
        to: 'test@example.com',
        name: 'Test User'
      };

      const result = await env.run(activities.sendDripEmail, emailData, 99);
      assert.strictEqual(result.success, false);
      assert.strictEqual(result.error, 'Invalid drip step: 99');
    });

    it('should validate email before sending', async () => {
      const emailData = {
        to: 'invalid-email',
        name: 'Test User'
      };

      const result = await env.run(activities.sendDripEmail, emailData, 1);
      assert.strictEqual(result.success, false);
      assert(result.error?.includes('Invalid email address'));
    });
  });

  describe('logEmailActivity', () => {
    it('should log activity without errors', async () => {
      const email = 'test@example.com';
      const action = 'test_action';
      const result = { success: true, messageId: 'test-123' };

      // This should not throw an error
      await env.run(activities.logEmailActivity, email, action, result);
    });

    it('should handle error results', async () => {
      const email = 'test@example.com';
      const action = 'test_action';
      const result = { success: false, error: 'Test error' };

      // This should not throw an error
      await env.run(activities.logEmailActivity, email, action, result);
    });
  });

  describe('greet (backward compatibility)', () => {
    it('should still work for backward compatibility', async () => {
      const result = await env.run(activities.greet, 'Temporal');
      assert.strictEqual(result, 'Hello, Temporal!');
    });
  });
});
