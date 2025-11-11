/**
 * Email Service
 * Handles all email sending functionality
 * Uses SendGrid for production, console.log for development
 */

const nodemailer = require('nodemailer');

// Email configuration
const EMAIL_CONFIG = {
  from: process.env.EMAIL_FROM || 'noreply@sharebill.app',
  fromName: process.env.EMAIL_FROM_NAME || 'ShareBill',
  replyTo: process.env.EMAIL_REPLY_TO || 'support@sharebill.app',
};

// Development: Use ethereal email (fake SMTP)
let transporter;

/**
 * Initialize email transporter
 */
async function initializeTransporter() {
  if (process.env.NODE_ENV === 'production' && process.env.SENDGRID_API_KEY) {
    // Production: Use SendGrid
    const sgMail = require('@sendgrid/mail');
    sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    
    transporter = {
      sendMail: async (options) => {
        await sgMail.send({
          from: {
            email: EMAIL_CONFIG.from,
            name: EMAIL_CONFIG.fromName,
          },
          to: options.to,
          subject: options.subject,
          text: options.text,
          html: options.html,
        });
      }
    };
    
    console.log('✅ Email service initialized: SendGrid');
  } else {
    // Development: Use nodemailer with ethereal
    const testAccount = await nodemailer.createTestAccount();
    
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    
    console.log('⚠️ Email service initialized: Development mode (Ethereal)');
    console.log(`📧 View emails at: https://ethereal.email/messages`);
  }
}

// Initialize on module load
let transporterInitialized = false;
const initPromise = initializeTransporter()
  .then(() => {
    transporterInitialized = true;
  })
  .catch(console.error);

/**
 * Send email
 * @param {Object} options - Email options
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.text - Plain text content
 * @param {string} options.html - HTML content
 */
async function sendEmail({ to, subject, text, html }) {
  try {
    // Ensure transporter is initialized
    if (!transporterInitialized) {
      await initPromise;
    }
    
    if (!transporter) {
      await initializeTransporter();
    }

    const info = await transporter.sendMail({
      from: `"${EMAIL_CONFIG.fromName}" <${EMAIL_CONFIG.from}>`,
      to,
      subject,
      text,
      html,
    });

    if (process.env.NODE_ENV !== 'production') {
      console.log('📧 Email sent:', {
        to,
        subject,
        messageId: info.messageId,
        previewUrl: nodemailer.getTestMessageUrl(info),
      });
    }

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    console.error('❌ Email send error:', error);
    throw error;
  }
}

/**
 * Send password reset email
 */
async function sendPasswordResetEmail(email, resetToken, displayName) {
  const resetUrl = `${process.env.APP_URL}/reset-password?token=${resetToken}`;
  
  const subject = 'Reset Your ShareBill Password';
  
  const text = `
Hello ${displayName || 'there'},

You requested to reset your password for ShareBill.

Click the link below to reset your password:
${resetUrl}

This link will expire in 1 hour.

If you didn't request this, please ignore this email.

Best regards,
ShareBill Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #4F46E5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; }
    .button { display: inline-block; background: #4F46E5; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
    .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🔐 Reset Your Password</h1>
    </div>
    <div class="content">
      <p>Hello ${displayName || 'there'},</p>
      <p>You requested to reset your password for <strong>ShareBill</strong>.</p>
      <p>Click the button below to reset your password:</p>
      <a href="${resetUrl}" class="button">Reset Password</a>
      <p><small>Or copy this link: ${resetUrl}</small></p>
      <p><strong>This link will expire in 1 hour.</strong></p>
      <p>If you didn't request this, please ignore this email.</p>
      <div class="footer">
        <p>Best regards,<br>ShareBill Team</p>
        <p>This is an automated email. Please do not reply.</p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();

  return sendEmail({ to: email, subject, text, html });
}

/**
 * Send welcome email
 */
async function sendWelcomeEmail(email, displayName) {
  const subject = 'Welcome to ShareBill! 🎉';
  
  const text = `
Hello ${displayName},

Welcome to ShareBill! 🎉

We're excited to have you on board. ShareBill makes it easy to split bills and manage shared expenses with friends and family.

Here's what you can do:
- Create events for trips, dinners, or any shared expenses
- Add bills and split them 4 different ways
- Track who paid and who owes what
- Settle up easily

Get started by creating your first event!

If you need help, check out our FAQ or contact support.

Happy sharing!
ShareBill Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background: #f9fafb; padding: 30px; }
    .feature { background: white; padding: 15px; margin: 10px 0; border-radius: 6px; border-left: 4px solid #4F46E5; }
    .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎉 Welcome to ShareBill!</h1>
      <p>We're excited to have you on board, ${displayName}!</p>
    </div>
    <div class="content">
      <p>ShareBill makes it easy to split bills and manage shared expenses with friends and family.</p>
      
      <h3>🚀 Here's what you can do:</h3>
      
      <div class="feature">
        <strong>📅 Create Events</strong><br>
        For trips, dinners, or any shared expenses
      </div>
      
      <div class="feature">
        <strong>💰 Add Bills</strong><br>
        Split them 4 different ways: equal, percentage, custom, or itemized
      </div>
      
      <div class="feature">
        <strong>📊 Track Everything</strong><br>
        See who paid and who owes what at a glance
      </div>
      
      <div class="feature">
        <strong>✅ Settle Up</strong><br>
        Mark payments and settle debts easily
      </div>
      
      <p style="margin-top: 20px;"><strong>Ready to get started?</strong> Create your first event and invite your friends!</p>
      
      <div class="footer">
        <p>Need help? Contact us at support@sharebill.app</p>
        <p>Happy sharing! 🎊<br>ShareBill Team</p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();

  return sendEmail({ to: email, subject, text, html });
}

/**
 * Send payment reminder email
 */
async function sendPaymentReminderEmail(email, displayName, billTitle, amount, eventName) {
  const subject = `Payment Reminder: ${billTitle}`;
  
  const text = `
Hello ${displayName},

This is a reminder that you have an outstanding payment:

Event: ${eventName}
Bill: ${billTitle}
Amount: ${amount} đ

Please mark as paid in the app once you've settled this.

Best regards,
ShareBill Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #F59E0B; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background: #f9fafb; padding: 30px; }
    .bill-info { background: white; padding: 20px; margin: 20px 0; border-radius: 6px; border: 2px solid #F59E0B; }
    .amount { font-size: 32px; color: #F59E0B; font-weight: bold; }
    .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>⏰ Payment Reminder</h1>
    </div>
    <div class="content">
      <p>Hello ${displayName},</p>
      <p>This is a friendly reminder that you have an outstanding payment:</p>
      
      <div class="bill-info">
        <p><strong>Event:</strong> ${eventName}</p>
        <p><strong>Bill:</strong> ${billTitle}</p>
        <p class="amount">${amount} đ</p>
      </div>
      
      <p>Please mark as paid in the app once you've settled this.</p>
      
      <div class="footer">
        <p>Best regards,<br>ShareBill Team</p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();

  return sendEmail({ to: email, subject, text, html });
}

/**
 * Send weekly summary email
 */
async function sendWeeklySummaryEmail(email, displayName, summary) {
  const subject = `Your Weekly Summary - ShareBill`;
  
  const text = `
Hello ${displayName},

Here's your ShareBill activity for this week:

Bills Created: ${summary.billsCreated}
Payments Made: ${summary.paymentsMade}
Amount Spent: ${summary.totalSpent} đ
Amount Received: ${summary.totalReceived} đ

Current Balance:
- You owe: ${summary.totalOwed} đ
- Owed to you: ${summary.totalOwedToYou} đ

Keep track of your expenses with ShareBill!

Best regards,
ShareBill Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background: #f9fafb; padding: 30px; }
    .stat { background: white; padding: 15px; margin: 10px 0; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
    .stat-value { font-size: 24px; font-weight: bold; color: #4F46E5; }
    .balance { background: #FEF3C7; padding: 20px; margin: 20px 0; border-radius: 6px; border-left: 4px solid #F59E0B; }
    .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 Your Weekly Summary</h1>
      <p>Hello ${displayName}!</p>
    </div>
    <div class="content">
      <p>Here's your ShareBill activity for this week:</p>
      
      <div class="stat">
        <span>Bills Created</span>
        <span class="stat-value">${summary.billsCreated}</span>
      </div>
      
      <div class="stat">
        <span>Payments Made</span>
        <span class="stat-value">${summary.paymentsMade}</span>
      </div>
      
      <div class="stat">
        <span>Amount Spent</span>
        <span class="stat-value">${summary.totalSpent} đ</span>
      </div>
      
      <div class="stat">
        <span>Amount Received</span>
        <span class="stat-value">${summary.totalReceived} đ</span>
      </div>
      
      <div class="balance">
        <h3>💰 Current Balance</h3>
        <p><strong>You owe:</strong> ${summary.totalOwed} đ</p>
        <p><strong>Owed to you:</strong> ${summary.totalOwedToYou} đ</p>
      </div>
      
      <p>Keep track of your expenses with ShareBill! 📱</p>
      
      <div class="footer">
        <p>Best regards,<br>ShareBill Team</p>
        <p><small>Don't want these emails? Update your preferences in the app.</small></p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();

  return sendEmail({ to: email, subject, text, html });
}

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendPaymentReminderEmail,
  sendWeeklySummaryEmail,
};
