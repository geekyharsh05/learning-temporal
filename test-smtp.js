const nodemailer = require('nodemailer');
require('dotenv').config();

async function testSMTP() {
  console.log('🧪 Testing SMTP Configuration...\n');

  // Display current configuration (without showing password)
  console.log('📧 Current SMTP Settings:');
  console.log(`Host: ${process.env.SMTP_HOST || 'Not set'}`);
  console.log(`Port: ${process.env.SMTP_PORT || 'Not set'}`);
  console.log(`User: ${process.env.SMTP_USER || 'Not set'}`);
  console.log(`Pass: ${process.env.SMTP_PASS ? '***set***' : 'Not set'}\n`);

  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.error('❌ Missing SMTP configuration!');
    console.log('📝 Please create a .env file with your SMTP settings.');
    console.log('📖 See SMTP-SETUP-GUIDE.md for detailed instructions.');
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  try {
    console.log('🔍 Verifying SMTP connection...');
    await transporter.verify();
    console.log('✅ SMTP connection successful!\n');

    console.log('📤 Sending test email...');
    const info = await transporter.sendMail({
      from: `"Temporal Email Test" <${process.env.SMTP_USER}>`,
      to: process.env.SMTP_USER, // Send to yourself
      subject: '🎉 SMTP Test Email - Success!',
      html: `
        <h2>🎉 Congratulations!</h2>
        <p>Your SMTP configuration is working correctly.</p>
        <p><strong>Provider:</strong> ${process.env.SMTP_HOST}</p>
        <p><strong>Port:</strong> ${process.env.SMTP_PORT || '587'}</p>
        <p><strong>Time:</strong> ${new Date().toLocaleString()}</p>
        <hr>
        <p><em>This email was sent from your Temporal email automation system.</em></p>
      `,
    });

    console.log('✅ Test email sent successfully!');
    console.log(`📧 Message ID: ${info.messageId}`);
    console.log('📬 Check your inbox for the test email.\n');

    console.log('🚀 Your SMTP is ready for the Temporal email workflows!');
    console.log('Run: npm run email:welcome');

  } catch (error) {
    console.error('❌ SMTP Error:', error.message);
    console.log('\n🔧 Troubleshooting:');
    
    if (error.message.includes('authentication') || error.message.includes('535')) {
      console.log('• Check your username and password');
      console.log('• For Gmail: Use app password, not regular password');
      console.log('• Enable 2-factor authentication if required');
    }
    
    if (error.message.includes('timeout') || error.message.includes('ECONNREFUSED')) {
      console.log('• Check your SMTP host and port');
      console.log('• Try port 465 instead of 587');
      console.log('• Check firewall/network settings');
    }
    
    console.log('\n📖 See SMTP-SETUP-GUIDE.md for detailed setup instructions.');
  }
}

testSMTP().catch(console.error);
