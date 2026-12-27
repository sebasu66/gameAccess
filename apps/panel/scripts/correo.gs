// Google Apps Script for Game Access's mailbox: tells the panel about each new message (sender and subject only).
// In script.google.com, signed in to that mailbox: paste this, set TOKEN to the panel's MAIL_TOKEN under
// Project settings > Script properties, run `revisar` once to authorize it, and add a time trigger every 5 minutes.
const URL_PANEL = 'https://gameaccess-panel.gameaccess.workers.dev/hook/mail';

function revisar() {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  const label = GmailApp.getUserLabelByName('panel-avisado') || GmailApp.createLabel('panel-avisado');
  for (const thread of GmailApp.search('in:inbox is:unread newer_than:2d', 0, 20)) {
    const message = thread.getMessages().pop();
    const reply = UrlFetchApp.fetch(URL_PANEL, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'X-Mail-Token': token },
      payload: JSON.stringify({ id: message.getId(), from: message.getFrom(), subject: message.getSubject() }),
    });
    if (reply.getResponseCode() === 200) thread.addLabel(label);
  }
}
