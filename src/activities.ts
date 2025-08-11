import nodemailer from 'nodemailer';
import { z } from 'zod';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Email configuration - uses environment variables
const emailConfig = {
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER || 'your-email@gmail.com',
    pass: process.env.SMTP_PASS || 'your-app-password',
  },
};

// Email templates
export const emailTemplates = {
  welcome: {
    subject: 'Welcome to Our Platform! 🎉',
    html: `
      <h1>Welcome {{name}}!</h1>
      <p>Thank you for joining our platform. We're excited to have you on board!</p>
      <p>Here's what you can do next:</p>
      <ul>
        <li>Complete your profile</li>
        <li>Explore our features</li>
        <li>Join our community</li>
      </ul>
      <p>Best regards,<br>The Team</p>
    `,
  },
  reminder: {
    subject: 'Don\'t forget to complete your setup',
    html: `
      <h1>Hi {{name}},</h1>
      <p>We noticed you haven't completed your profile setup yet.</p>
      <p>It only takes 2 minutes and helps us provide you with a better experience.</p>
      <a href="{{setupUrl}}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Complete Setup</a>
      <p>Best regards,<br>The Team</p>
    `,
  },
  drip1: {
    subject: 'Getting Started Guide - Day 1',
    html: `
      <h1>Hi {{name}},</h1>
      <p>Welcome to day 1 of your journey with us!</p>
      <p>Today, let's focus on getting familiar with the basics:</p>
      <ul>
        <li>Dashboard overview</li>
        <li>Creating your first project</li>
        <li>Understanding the interface</li>
      </ul>
      <p>Happy exploring!<br>The Team</p>
    `,
  },
  drip2: {
    subject: 'Tips & Tricks - Day 3',
    html: `
      <h1>Hi {{name}},</h1>
      <p>Ready for some pro tips?</p>
      <p>Here are some advanced features that can boost your productivity:</p>
      <ul>
        <li>Keyboard shortcuts</li>
        <li>Automation features</li>
        <li>Integration options</li>
      </ul>
      <p>Keep up the great work!<br>The Team</p>
    `,
  },
  drip3: {
    subject: 'Community & Support - Day 7',
    html: `
      <h1>Hi {{name}},</h1>
      <p>You've been with us for a week now - that's awesome!</p>
      <p>Did you know we have a vibrant community?</p>
      <ul>
        <li>Join our Discord server</li>
        <li>Follow us on social media</li>
        <li>Read our blog for updates</li>
      </ul>
      <p>We're here to help!<br>The Team</p>
    `,
  },
};

// Zod schemas for type-safe validation
export const EmailDataSchema = z.object({
  to: z.string().email('Invalid email address'),
  name: z.string().min(1, 'Name is required'),
  setupUrl: z.string().url('Invalid URL').optional(),
});

export const EmailResultSchema = z.object({
  success: z.boolean(),
  messageId: z.string().optional(),
  error: z.string().optional(),
});

export type EmailData = z.infer<typeof EmailDataSchema>;
export type EmailResult = z.infer<typeof EmailResultSchema>;

// Activity: Validate email address using Zod
export async function validateEmail(email: string): Promise<boolean> {
  try {
    // Use Zod's email validation
    z.string().email().parse(email);
    return true;
  } catch (error) {
    // Zod validation failed
    return false;
  }
}

// Activity: Validate complete email data
export async function validateEmailData(emailData: unknown): Promise<{ valid: boolean; error?: string; data?: EmailData }> {
  try {
    const validatedData = EmailDataSchema.parse(emailData);
    return { valid: true, data: validatedData };
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errorMessage = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ');
      return { valid: false, error: errorMessage };
    }
    return { valid: false, error: 'Unknown validation error' };
  }
}

// Activity: Send welcome email
export async function sendWelcomeEmail(emailData: EmailData): Promise<EmailResult> {
  try {
    // Validate the complete email data using Zod
    const validation = await validateEmailData(emailData);
    if (!validation.valid) {
      return { success: false, error: validation.error || 'Validation failed' };
    }

    const transporter = nodemailer.createTransport(emailConfig);
    const template = emailTemplates.welcome;
    
    const mailOptions = {
      from: '"Our Platform" <noreply@ourplatform.com>',
      to: emailData.to,
      subject: template.subject,
      html: template.html.replace(/{{name}}/g, emailData.name),
    };

    const info = await transporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Activity: Send reminder email
export async function sendReminderEmail(emailData: EmailData): Promise<EmailResult> {
  try {
    // Validate the complete email data using Zod
    const validation = await validateEmailData(emailData);
    if (!validation.valid) {
      return { success: false, error: validation.error || 'Validation failed' };
    }

    const transporter = nodemailer.createTransport(emailConfig);
    const template = emailTemplates.reminder;
    
    const mailOptions = {
      from: '"Our Platform" <noreply@ourplatform.com>',
      to: emailData.to,
      subject: template.subject,
      html: template.html
        .replace(/{{name}}/g, emailData.name)
        .replace(/{{setupUrl}}/g, emailData.setupUrl || 'https://ourplatform.com/setup'),
    };

    const info = await transporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Activity: Send drip campaign email
export async function sendDripEmail(emailData: EmailData, step: number): Promise<EmailResult> {
  try {
    // Validate the complete email data using Zod
    const validation = await validateEmailData(emailData);
    if (!validation.valid) {
      return { success: false, error: validation.error || 'Validation failed' };
    }

    const templateKey = `drip${step}` as keyof typeof emailTemplates;
    const template = emailTemplates[templateKey];
    
    if (!template) {
      return { success: false, error: `Invalid drip step: ${step}` };
    }

    const transporter = nodemailer.createTransport(emailConfig);
    
    const mailOptions = {
      from: '"Our Platform" <noreply@ourplatform.com>',
      to: emailData.to,
      subject: template.subject,
      html: template.html.replace(/{{name}}/g, emailData.name),
    };

    const info = await transporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Activity: Log email activity
export async function logEmailActivity(
  email: string,
  action: string,
  result: EmailResult
): Promise<void> {
  // In a real application, this would log to a database or logging service
  console.log(`[${new Date().toISOString()}] Email Activity:`, {
    email,
    action,
    success: result.success,
    messageId: result.messageId,
    error: result.error,
  });
}

// Keep the original greet function for backward compatibility
export async function greet(name: string): Promise<string> {
  return `Hello, ${name}!`;
}
