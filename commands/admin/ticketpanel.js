const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { sendTicketPanel } = require("../../systems/tickets");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ticketpanel")
    .setDescription("Send the ticket panel to a channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Channel to send panel in").setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel") || interaction.channel;
    await sendTicketPanel(channel);
    await interaction.reply({ content: `✅ Ticket panel sent to ${channel}!`, ephemeral: true });
  },
};
