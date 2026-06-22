import nodemailer from 'nodemailer';
import logger from '../config/logger';
import { Lead } from '../models/types';

let transporter: nodemailer.Transporter | null = null;

// Initialize mail transporter
export async function getTransporter(): Promise<nodemailer.Transporter> {
  if (transporter) return transporter;

  const hasSmtpConfig =
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS;

  if (process.env.NODE_ENV === 'test') {
    logger.info('Running in test mode. Using local offline stream transport.');
    transporter = nodemailer.createTransport({
      streamTransport: true,
      newline: 'windows',
      buffer: true,
    });
  } else if (hasSmtpConfig) {
    logger.info('Using configured SMTP settings for mail delivery.');
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    logger.info('No SMTP credentials found in environment. Initializing Ethereal Test Account...');
    try {
      const testAccount = await nodemailer.createTestAccount();
      logger.info(`Ethereal Test Account Created! User: ${testAccount.user}`);
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    } catch (error) {
      logger.error('Failed to create Ethereal Email test account. Falling back to console mail log.', error);
      // Mock transporter
      transporter = nodemailer.createTransport({
        streamTransport: true,
        newline: 'windows',
        buffer: true,
      });
    }
  }

  return transporter;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<{ messageId: string; previewUrl?: string | false }> {
  const mailClient = await getTransporter();
  const from = process.env.SMTP_FROM || 'LeadGen Service <noreply@leadgen.com>';

  const mailOptions = {
    from,
    to: options.to,
    subject: options.subject,
    text: options.text || 'New Lead Alert',
    html: options.html,
  };

  const info = await mailClient.sendMail(mailOptions);
  const previewUrl = nodemailer.getTestMessageUrl(info);

  if (previewUrl) {
    logger.info(`[Email Alert Sent] To: ${options.to} | Preview URL: ${previewUrl}`);
  } else {
    logger.info(`[Email Alert Sent] To: ${options.to} | Message ID: ${info.messageId}`);
  }

  return {
    messageId: info.messageId,
    previewUrl,
  };
}

export async function sendLeadAlertEmail(businessEmail: string, businessName: string, lead: Lead): Promise<boolean> {
  const subject = `🔥 New Lead Alert: ${lead.category} project in ${lead.location}`;
  
  const tagsHtml = lead.tags 
    ? JSON.parse(lead.tags).map((tag: string) => `<span style="background-color: #e2e8f0; color: #4a5568; padding: 4px 8px; border-radius: 4px; font-size: 12px; margin-right: 4px; display: inline-block;">#${tag}</span>`).join('')
    : '';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #2b6cb0;">Lead Generation Service</h2>
      <p>Hello <strong>${businessName}</strong>,</p>
      <p>We found a new service request matching your business preferences!</p>
      
      <div style="background-color: #f7fafc; padding: 15px; border-left: 4px solid #3182ce; border-radius: 4px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #2d3748;">Lead Details</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 5px 0; color: #718096; width: 100px;">Category:</td>
            <td style="padding: 5px 0; font-weight: bold; color: #2d3748;">${lead.category}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #718096;">Location:</td>
            <td style="padding: 5px 0; font-weight: bold; color: #2d3748;">${lead.location}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #718096;">Est. Budget:</td>
            <td style="padding: 5px 0; font-weight: bold; color: #2f855a;">$${lead.budget.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #718096; vertical-align: top;">Description:</td>
            <td style="padding: 5px 0; color: #2d3748; line-height: 1.4;">${lead.description}</td>
          </tr>
        </table>
        ${tagsHtml ? `<div style="margin-top: 15px;">${tagsHtml}</div>` : ''}
      </div>

      <div style="margin: 25px 0 15px 0; text-align: center;">
        <a href="http://localhost:${process.env.PORT || 3000}/api/leads/${lead.id}" 
           style="background-color: #3182ce; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          View Full Lead Info
        </a>
      </div>

      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #a0aec0; text-align: center;">
        You received this lead alert because of your matching service configurations. To unsubscribe or modify notifications, update your preferences in the Business Dashboard.
      </p>
    </div>
  `;

  try {
    await sendEmail({ to: businessEmail, subject, html });
    return true;
  } catch (error) {
    logger.error(`Error sending lead alert email to ${businessEmail}:`, error);
    return false;
  }
}
