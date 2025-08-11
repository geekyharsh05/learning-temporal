import { Connection, Client } from '@temporalio/client';
import { 
  welcomeEmailWorkflow, 
  dripCampaignWorkflow, 
  userOnboardingWorkflow,
  cancelWorkflowSignal,
  getWorkflowStatusQuery 
} from './workflows';
import type { WelcomeWorkflowParams, DripCampaignParams } from './workflows';
import { nanoid } from 'nanoid';

// Sample user data for testing
const sampleUsers = [
  {
    to: 'hp424805@gmail.com',
    name: 'Harsh Vardhan Pandey',
    setupUrl: 'https://ourplatform.com/setup?token=abc123'
  },
  {
    to: 'user2@example.com',
    name: 'Bob Smith',
    setupUrl: 'https://ourplatform.com/setup?token=def456'
  },
  {
    to: 'user3@example.com',
    name: 'Carol Williams',
    setupUrl: 'https://ourplatform.com/setup?token=ghi789'
  }
];

async function runWelcomeWorkflow(client: Client, userIndex: number = 0) {
  const user = sampleUsers[userIndex] || sampleUsers[0];
  
  const params: WelcomeWorkflowParams = {
    emailData: user,
    sendReminder: true,
    reminderDelayHours: 2, // 2 hours for demo purposes (usually 24)
  };

  const workflowId = `welcome-${user.name.replace(/\s+/g, '-').toLowerCase()}-${nanoid()}`;

  console.log(`🚀 Starting welcome workflow for ${user.name} (${user.to})`);
  console.log(`Workflow ID: ${workflowId}`);

  const handle = await client.workflow.start(welcomeEmailWorkflow, {
    taskQueue: 'email-automation',
    args: [params],
    workflowId,
  });

  console.log(`Welcome workflow started: ${handle.workflowId}`);
  
  // Query workflow status periodically
  console.log('\n📊 Monitoring workflow status...');
  const monitoringInterval = setInterval(async () => {
    try {
      const status = await handle.query(getWorkflowStatusQuery);
      console.log(`Status: ${status}`);
    } catch (error) {
      console.log('Workflow completed or error occurred');
      clearInterval(monitoringInterval);
    }
  }, 5000);

  // Wait for result
  try {
    const result = await handle.result();
    clearInterval(monitoringInterval);
    console.log('\n🎉 Welcome workflow completed!');
    console.log('Results:', result);
    return result;
  } catch (error) {
    clearInterval(monitoringInterval);
    console.error('❌ Welcome workflow failed:', error);
    throw error;
  }
}

async function runDripCampaign(client: Client, userIndex: number = 0) {
  const user = sampleUsers[userIndex] || sampleUsers[0];
  
  const params: DripCampaignParams = {
    emailData: user,
    steps: [1, 2, 3],
    delaysBetweenSteps: ['30 seconds', '1 minute', '2 minutes'], // Short delays for demo
  };

  const workflowId = `drip-${user.name.replace(/\s+/g, '-').toLowerCase()}-${nanoid()}`;

  console.log(`🚀 Starting drip campaign for ${user.name} (${user.to})`);
  console.log(`Workflow ID: ${workflowId}`);
  console.log('Steps:', params.steps);
  console.log('Delays:', params.delaysBetweenSteps);

  const handle = await client.workflow.start(dripCampaignWorkflow, {
    taskQueue: 'email-automation',
    args: [params],
    workflowId,
  });

  console.log(`✅ Drip campaign started: ${handle.workflowId}`);
  
  // Query workflow status periodically
  console.log('\n📊 Monitoring workflow status...');
  const monitoringInterval = setInterval(async () => {
    try {
      const status = await handle.query(getWorkflowStatusQuery);
      console.log(`Status: ${status}`);
    } catch (error) {
      console.log('Workflow completed or error occurred');
      clearInterval(monitoringInterval);
    }
  }, 10000);

  // Wait for result
  try {
    const result = await handle.result();
    clearInterval(monitoringInterval);
    console.log('\n🎉 Drip campaign completed!');
    console.log('Results:', result);
    return result;
  } catch (error) {
    clearInterval(monitoringInterval);
    console.error('❌ Drip campaign failed:', error);
    throw error;
  }
}

async function runOnboardingWorkflow(client: Client, userIndex: number = 0) {
  const user = sampleUsers[userIndex] || sampleUsers[0];
  
  const params: WelcomeWorkflowParams = {
    emailData: user,
  };

  const workflowId = `onboarding-${user.name.replace(/\s+/g, '-').toLowerCase()}-${nanoid()}`;

  console.log(`🚀 Starting onboarding workflow for ${user.name} (${user.to})`);
  console.log(`Workflow ID: ${workflowId}`);

  const handle = await client.workflow.start(userOnboardingWorkflow, {
    taskQueue: 'email-automation',
    args: [params],
    workflowId,
  });

  console.log(`Onboarding workflow started: ${handle.workflowId}`);
  
  // For onboarding, just start and return the handle for monitoring
  console.log('\n📊 Onboarding workflow running in background...');
  console.log('💡 This workflow will run over several days. Use the Temporal UI to monitor progress.');
  console.log(`🌐 Temporal UI: http://localhost:8233/workflows/${workflowId}`);
  
  return handle;
}

async function demonstrateWorkflowControl(client: Client) {
  const user = sampleUsers[0];
  
  console.log('🧪 Demonstrating workflow control (signals and queries)...');
  
  // Start a drip campaign
  const params: DripCampaignParams = {
    emailData: user,
    steps: [1, 2, 3],
    delaysBetweenSteps: ['10 seconds', '10 seconds', '10 seconds'],
  };

  const workflowId = `control-demo-${nanoid()}`;
  const handle = await client.workflow.start(dripCampaignWorkflow, {
    taskQueue: 'email-automation',
    args: [params],
    workflowId,
  });

  console.log(`✅ Started workflow: ${workflowId}`);

  // Query status a few times
  console.log('\n📊 Querying status...');
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => setTimeout(resolve, 3000));
    try {
      const status = await handle.query(getWorkflowStatusQuery);
      console.log(`Status ${i + 1}: ${status}`);
    } catch (error) {
      console.log('Workflow completed or error occurred');
      break;
    }
  }

  // Send cancel signal
  console.log('\n🛑 Sending cancel signal...');
  await handle.signal(cancelWorkflowSignal);
  
  try {
    const result = await handle.result();
    console.log('🎯 Workflow result after cancellation:', result);
  } catch (error) {
    console.error('❌ Error after cancellation:', error);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'welcome';
  const userIndex = parseInt(args[1]) || 0;

  // Connect to Temporal
  const connection = await Connection.connect({ address: 'localhost:7233' });
  const client = new Client({
    connection,
    namespace: 'default',
  });

  console.log('📧 Email Automation Client');
  console.log('========================');
  console.log(`Command: ${command}`);
  console.log(`User: ${sampleUsers[userIndex]?.name || 'Default user'}\n`);

  try {
    switch (command) {
      case 'welcome':
        await runWelcomeWorkflow(client, userIndex);
        break;
        
      case 'drip':
        await runDripCampaign(client, userIndex);
        break;
        
      case 'onboarding':
        await runOnboardingWorkflow(client, userIndex);
        break;
        
      case 'control':
        await demonstrateWorkflowControl(client);
        break;
        
      default:
        console.log('Available commands:');
        console.log('  welcome    - Send welcome email with optional reminder');
        console.log('  drip       - Run drip email campaign');
        console.log('  onboarding - Run full onboarding sequence');
        console.log('  control    - Demonstrate workflow signals and queries');
        console.log('\nUsage: npm run email:<command> [userIndex]');
        console.log('Example: npm run email:welcome 1');
        break;
    }
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await connection.close();
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down email client...');
  process.exit(0);
});

main().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
