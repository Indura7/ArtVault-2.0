import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';

// Server-side Supabase client (add SUPABASE_SERVICE_ROLE_KEY in .env.local once RLS is enabled)
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface EmailPayload {
  type: 'artwork_approved' | 'workshop_approved' | 'custom';
  subject?: string;
  message?: string;
  itemTitle?: string;
  itemLink?: string;
  imageUrl?: string;
  price?: number | string;
  target?: 'all' | 'customers' | 'subscribers';
}

export async function POST(request: Request) {
  try {
    const body: EmailPayload = await request.json();
    const {
      type,
      subject,
      message,
      itemTitle,
      itemLink,
      imageUrl,
      price,
      target = 'all',
    } = body;

    // 1. Collect unique recipient emails from `customer` and `subscribers`
    const emailSet = new Set<string>();

    if (target === 'all' || target === 'customers') {
      const { data: customers, error: custError } = await supabase
        .from('customer')
        .select('email');
      if (custError) console.error('Customer fetch error:', custError);
      customers?.forEach((c) => {
        if (c.email) emailSet.add(c.email.trim().toLowerCase());
      });
    }

    if (target === 'all' || target === 'subscribers') {
      const { data: subscribers, error: subError } = await supabase
        .from('subscribers')
        .select('email');
      if (subError) console.error('Subscriber fetch error:', subError);
      subscribers?.forEach((s) => {
        if (s.email) emailSet.add(s.email.trim().toLowerCase());
      });
    }

    const recipients = Array.from(emailSet);

    if (recipients.length === 0) {
      return NextResponse.json({ message: 'No recipients found.' }, { status: 200 });
    }

    // 2. Build promotional subject & HTML email template
    let emailSubject = subject || '🎨 Update from ArtVault';
    let emailHtml = '';

    const imageBlock = imageUrl
      ? `<img src="${imageUrl}" alt="${itemTitle || 'ArtVault'}" style="width:100%;max-height:280px;object-fit:cover;border-radius:8px;margin:16px 0;" />`
      : '';

    const priceBlock =
      price !== undefined && price !== null && price !== ''
        ? `<p style="font-size:18px;font-weight:bold;color:#1e293b;margin:12px 0;">Price: $${Number(price).toFixed(2)}</p>`
        : '';

    if (type === 'artwork_approved') {
      emailSubject = `✨ Just Arrived on ArtVault: ${itemTitle || 'New Artwork'}`;
      emailHtml = `
        <div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#7c3aed;margin-top:0;">Fresh Art Just Dropped! 🎨</h2>
          <p>Discover something new! <strong>${itemTitle || 'A brand-new piece'}</strong> is now available in the ArtVault gallery.</p>
          ${imageBlock}
          ${priceBlock}
          <p>Be among the first to explore the details, support the artist, or add it to your collection before it's gone.</p>
          ${
            itemLink
              ? `<p style="margin-top:24px;"><a href="${itemLink}" style="background:#7c3aed;color:#fff;padding:12px 24px;border-radius:25px;text-decoration:none;font-weight:bold;display:inline-block;">Explore Artwork</a></p>`
              : ''
          }
          <p style="font-size:12px;color:#64748b;margin-top:32px;">You received this because you're part of the ArtVault community.</p>
        </div>
      `;
    } else if (type === 'workshop_approved') {
      emailSubject = `🎓 Join Our New Workshop: ${itemTitle || 'Creative Session'}`;
      emailHtml = `
        <div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#7c3aed;margin-top:0;">Level Up Your Creativity! 🎓</h2>
          <p>Seats are now open for <strong>${itemTitle || 'our newest workshop'}</strong> on ArtVault.</p>
          ${imageBlock}
          ${priceBlock}
          <p>Don't miss this chance to learn directly from talented creators and sharpen your skills.</p>
          ${
            itemLink
              ? `<p style="margin-top:24px;"><a href="${itemLink}" style="background:#7c3aed;color:#fff;padding:12px 24px;border-radius:25px;text-decoration:none;font-weight:bold;display:inline-block;">Reserve Your Spot</a></p>`
              : ''
          }
          <p style="font-size:12px;color:#64748b;margin-top:32px;">You received this because you're part of the ArtVault community.</p>
        </div>
      `;
    } else {
      // Custom admin broadcast email
      if (!subject || !message) {
        return NextResponse.json(
          { error: 'Subject and message are required for custom emails.' },
          { status: 400 }
        );
      }
      emailHtml = `
        <div style="font-family:Arial,sans-serif;padding:24px;color:#1e293b;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#7c3aed;margin-top:0;">${emailSubject}</h2>
          <p style="white-space:pre-line;line-height:1.6;">${message}</p>
          <p style="font-size:12px;color:#64748b;margin-top:32px;">You received this because you're part of the ArtVault community.</p>
        </div>
      `;
    }

    // 3. Configure Nodemailer (Gmail SMTP)
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD,
      },
    });

    // 4. Send email using BCC so recipients cannot see each other's emails
    await transporter.sendMail({
      from: `"ArtVault" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      bcc: recipients,
      subject: emailSubject,
      html: emailHtml,
    });

    return NextResponse.json(
      { message: `Email sent successfully to ${recipients.length} recipient(s)!` },
      { status: 200 }
    );
  } catch (error) {
    console.error('SMTP Error:', error);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
}