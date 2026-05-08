/**
 * 🎫 Ticket System — Nyrox Community
 * Features: Panel, categories, claim, close, transcript, reopen, delete
 */

const {
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  ChannelType,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

// In-memory store (use a DB like SQLite/MongoDB in production)
const openTickets = new Map(); // userId → channelId
const ticketData = new Map(); // channelId → { userId, category, claimed, messages[] }

const TICKET_CATEGORIES = [
  {
    value: "general",
    label: "❓ General Support",
    description: "General questions and help",
    emoji: "❓",
    color: "#5865F2",
  },
  {
    value: "report",
    label: "🚨 Report a User",
    description: "Report rule violations",
    emoji: "🚨",
    color: "#ED4245",
  },
  {
    value: "appeal",
    label: "⚖️ Ban / Mute Appeal",
    description: "Appeal a punishment",
    emoji: "⚖️",
    color: "#FEE75C",
  },
  {
    value: "partner",
    label: "🤝 Partnership",
    description: "Apply for partnership",
    emoji: "🤝",
    color: "#57F287",
  },
  {
    value: "other",
    label: "📋 Other",
    description: "Anything else",
    emoji: "📋",
    color: "#EB459E",
  },
];

function init(client) {
  client.on("systemInteraction", async (interaction) => {
    // ── Open Ticket Panel Button ────────────────────────────────────────────
    if (interaction.customId === "ticket_open") {
      const select = new StringSelectMenuBuilder()
        .setCustomId("ticket_category_select")
        .setPlaceholder("📂 Choose a ticket category...")
        .addOptions(
          TICKET_CATEGORIES.map((c) => ({
            label: c.label,
            value: c.value,
            description: c.description,
            emoji: c.emoji,
          }))
        );

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle("🎫 Open a Ticket")
            .setDescription(
              "Please select the category that best matches your issue."
            )
            .setColor("#5865F2"),
        ],
        components: [new ActionRowBuilder().addComponents(select)],
        ephemeral: true,
      });
    }

    // ── Category Selected ───────────────────────────────────────────────────
    if (interaction.customId === "ticket_category_select") {
      const category = interaction.values[0];
      const config = interaction.client.config;

      // Check max tickets
      if (openTickets.has(interaction.user.id)) {
        const existing = openTickets.get(interaction.user.id);
        const ch = interaction.guild.channels.cache.get(existing);
        if (ch) {
          return interaction.reply({
            content: `❌ You already have an open ticket: ${ch}`,
            ephemeral: true,
          });
        }
      }

      // Show reason modal
      const modal = new ModalBuilder()
        .setCustomId(`ticket_reason_${category}`)
        .setTitle("📝 Ticket Details");

      const reasonInput = new TextInputBuilder()
        .setCustomId("ticket_reason_input")
        .setLabel("Briefly describe your issue")
        .setStyle(TextInputStyle.Paragraph)
        .setMinLength(10)
        .setMaxLength(500)
        .setPlaceholder("Tell us what you need help with...")
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }

    // ── Modal Submit ────────────────────────────────────────────────────────
    if (interaction.customId.startsWith("ticket_reason_")) {
      const category = interaction.customId.replace("ticket_reason_", "");
      const reason =
        interaction.fields.getTextInputValue("ticket_reason_input");
      const config = interaction.client.config;
      const catInfo = TICKET_CATEGORIES.find((c) => c.value === category);

      await interaction.deferReply({ ephemeral: true });

      // Create ticket channel
      const ticketNumber = Date.now().toString().slice(-6);
      const channelName = `ticket-${interaction.user.username}-${ticketNumber}`;

      try {
        const ticketChannel = await interaction.guild.channels.create({
          name: channelName,
          type: ChannelType.GuildText,
          parent: config.channels.tickets || null,
          permissionOverwrites: [
            {
              id: interaction.guild.id,
              deny: [PermissionFlagsBits.ViewChannel],
            },
            {
              id: interaction.user.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.AttachFiles,
              ],
            },
            ...(config.roles.support
              ? [
                  {
                    id: config.roles.support,
                    allow: [
                      PermissionFlagsBits.ViewChannel,
                      PermissionFlagsBits.SendMessages,
                      PermissionFlagsBits.ReadMessageHistory,
                      PermissionFlagsBits.ManageMessages,
                    ],
                  },
                ]
              : []),
          ],
        });

        // Store ticket
        openTickets.set(interaction.user.id, ticketChannel.id);
        ticketData.set(ticketChannel.id, {
          userId: interaction.user.id,
          category,
          claimed: null,
          createdAt: new Date(),
          reason,
          messages: [],
        });

        // Ticket embed
        const ticketEmbed = new EmbedBuilder()
          .setTitle(`${catInfo.emoji} ${catInfo.label}`)
          .setDescription(
            [
              `> **User:** ${interaction.user}`,
              `> **Category:** ${catInfo.label}`,
              `> **Reason:**\n> ${reason}`,
              "",
              "Support will be with you shortly. Please be patient!",
            ].join("\n")
          )
          .setColor(catInfo.color)
          .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
          .setFooter({ text: `Ticket #${ticketNumber}` })
          .setTimestamp();

        const row1 = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("ticket_claim")
            .setLabel("Claim")
            .setStyle(ButtonStyle.Primary)
            .setEmoji("✋"),
          new ButtonBuilder()
            .setCustomId("ticket_close")
            .setLabel("Close")
            .setStyle(ButtonStyle.Danger)
            .setEmoji("🔒"),
          new ButtonBuilder()
            .setCustomId("ticket_transcript")
            .setLabel("Transcript")
            .setStyle(ButtonStyle.Secondary)
            .setEmoji("📄")
        );

        await ticketChannel.send({
          content: `${interaction.user} | <@&${config.roles.support}>`,
          embeds: [ticketEmbed],
          components: [row1],
        });

        await interaction.editReply({
          content: `✅ Your ticket has been created: ${ticketChannel}`,
        });

        // Log ticket open
        await logTicket(
          interaction.client,
          "open",
          interaction.user,
          ticketChannel,
          category,
          reason
        );
      } catch (err) {
        console.error("Ticket creation error:", err);
        await interaction.editReply({
          content: "❌ Failed to create ticket. Contact an admin.",
        });
      }
      return;
    }

    // ── Claim Ticket ────────────────────────────────────────────────────────
    if (interaction.customId === "ticket_claim") {
      const data = ticketData.get(interaction.channel.id);
      if (!data) return;

      const config = interaction.client.config;
      const member = interaction.member;
      const hasRole =
        member.roles.cache.has(config.roles.support) ||
        member.roles.cache.has(config.roles.mod) ||
        member.roles.cache.has(config.roles.admin);

      if (!hasRole) {
        return interaction.reply({
          content: "❌ Only support staff can claim tickets.",
          ephemeral: true,
        });
      }

      data.claimed = interaction.user.id;

      await interaction.channel.permissionOverwrites.edit(interaction.user.id, {
        ViewChannel: true,
        SendMessages: true,
      });

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setDescription(`✋ Ticket claimed by ${interaction.user}`)
            .setColor("#57F287"),
        ],
      });

      // Disable claim button
      const msg = interaction.message;
      const row = ActionRowBuilder.from(msg.components[0]);
      row.components[0].setDisabled(true).setLabel("Claimed");
      await msg.edit({ components: [row] });
      return;
    }

    // ── Close Ticket ────────────────────────────────────────────────────────
    if (interaction.customId === "ticket_close") {
      const data = ticketData.get(interaction.channel.id);
      if (!data) return;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ticket_close_confirm")
          .setLabel("Confirm Close")
          .setStyle(ButtonStyle.Danger)
          .setEmoji("🔒"),
        new ButtonBuilder()
          .setCustomId("ticket_reopen")
          .setLabel("Reopen")
          .setStyle(ButtonStyle.Success)
          .setEmoji("🔓"),
        new ButtonBuilder()
          .setCustomId("ticket_delete")
          .setLabel("Delete")
          .setStyle(ButtonStyle.Danger)
          .setEmoji("🗑️")
      );

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle("🔒 Close Ticket?")
            .setDescription("Choose an action for this ticket.")
            .setColor("#ED4245"),
        ],
        components: [row],
      });
      return;
    }

    // ── Confirm Close ───────────────────────────────────────────────────────
    if (interaction.customId === "ticket_close_confirm") {
      const data = ticketData.get(interaction.channel.id);
      if (!data) return;

      openTickets.delete(data.userId);

      // Remove user perms
      const user = await interaction.guild.members
        .fetch(data.userId)
        .catch(() => null);
      if (user) {
        await interaction.channel.permissionOverwrites
          .edit(data.userId, { ViewChannel: false })
          .catch(() => {});
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setDescription(
              `🔒 Ticket closed by ${interaction.user}\nUse **Reopen** or **Delete** to manage this ticket.`
            )
            .setColor("#ED4245"),
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("ticket_reopen")
              .setLabel("Reopen")
              .setStyle(ButtonStyle.Success)
              .setEmoji("🔓"),
            new ButtonBuilder()
              .setCustomId("ticket_delete")
              .setLabel("Delete")
              .setStyle(ButtonStyle.Danger)
              .setEmoji("🗑️")
          ),
        ],
      });

      await logTicket(
        interaction.client,
        "close",
        interaction.user,
        interaction.channel
      );
      return;
    }

    // ── Reopen Ticket ───────────────────────────────────────────────────────
    if (interaction.customId === "ticket_reopen") {
      const data = ticketData.get(interaction.channel.id);
      if (!data) return;

      const user = await interaction.guild.members
        .fetch(data.userId)
        .catch(() => null);
      if (user) {
        await interaction.channel.permissionOverwrites.edit(data.userId, {
          ViewChannel: true,
          SendMessages: true,
        });
      }

      openTickets.set(data.userId, interaction.channel.id);

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setDescription(`🔓 Ticket reopened by ${interaction.user}`)
            .setColor("#57F287"),
        ],
      });
      return;
    }

    // ── Delete Ticket ───────────────────────────────────────────────────────
    if (interaction.customId === "ticket_delete") {
      const data = ticketData.get(interaction.channel.id);
      if (!data) return;

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setDescription("🗑️ Deleting ticket in 5 seconds...")
            .setColor("#ED4245"),
        ],
      });

      await logTicket(
        interaction.client,
        "delete",
        interaction.user,
        interaction.channel
      );

      setTimeout(() => {
        ticketData.delete(interaction.channel.id);
        interaction.channel.delete().catch(() => {});
      }, 5000);
      return;
    }

    // ── Transcript ──────────────────────────────────────────────────────────
    if (interaction.customId === "ticket_transcript") {
      await interaction.deferReply({ ephemeral: true });

      const messages = await interaction.channel.messages
        .fetch({ limit: 100 })
        .catch(() => new Map());
      const sorted = [...messages.values()].reverse();

      let transcript = `=== NYROX COMMUNITY — TICKET TRANSCRIPT ===\n`;
      transcript += `Channel: #${interaction.channel.name}\n`;
      transcript += `Generated: ${new Date().toUTCString()}\n`;
      transcript += `===========================================\n\n`;

      for (const msg of sorted) {
        if (msg.author.bot) continue;
        transcript += `[${msg.createdAt.toUTCString()}] ${msg.author.tag}: ${msg.content}\n`;
      }

      const { AttachmentBuilder } = require("discord.js");
      const buffer = Buffer.from(transcript, "utf-8");
      const attachment = new AttachmentBuilder(buffer, {
        name: `transcript-${interaction.channel.name}.txt`,
      });

      await interaction.editReply({
        content: "📄 Transcript generated!",
        files: [attachment],
      });
    }
  });
}

// ── Log Helper ──────────────────────────────────────────────────────────────────
async function logTicket(client, action, user, channel, category, reason) {
  const config = client.config;
  const logChannel = client.channels.cache.get(config.channels.ticketLogs);
  if (!logChannel) return;

  const colors = {
    open: "#57F287",
    close: "#FEE75C",
    delete: "#ED4245",
  };
  const emojis = { open: "🎫", close: "🔒", delete: "🗑️" };

  const embed = new EmbedBuilder()
    .setTitle(`${emojis[action]} Ticket ${action.charAt(0).toUpperCase() + action.slice(1)}`)
    .addFields(
      { name: "User", value: `${user}`, inline: true },
      { name: "Channel", value: `#${channel.name}`, inline: true }
    )
    .setColor(colors[action])
    .setTimestamp();

  if (category)
    embed.addFields({ name: "Category", value: category, inline: true });
  if (reason) embed.addFields({ name: "Reason", value: reason });

  await logChannel.send({ embeds: [embed] }).catch(() => {});
}

// ── Send Ticket Panel ──────────────────────────────────────────────────────────
async function sendTicketPanel(channel) {
  const embed = new EmbedBuilder()
    .setTitle("🎫 Nyrox Community — Support")
    .setDescription(
      [
        "Need help? Click the button below to open a support ticket.",
        "",
        "**Available Categories:**",
        "❓ General Support — questions and help",
        "🚨 Report a User — report rule violations",
        "⚖️ Ban / Mute Appeal — appeal punishments",
        "🤝 Partnership — apply for partnership",
        "📋 Other — anything else",
        "",
        "Please be patient and provide as much detail as possible.",
      ].join("\n")
    )
    .setColor("#5865F2")
    .setImage("https://i.imgur.com/placeholder-nyrox-banner.png")
    .setFooter({ text: "Nyrox Community • Support System" })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_open")
      .setLabel("Open Ticket")
      .setStyle(ButtonStyle.Primary)
      .setEmoji("🎫")
  );

  await channel.send({ embeds: [embed], components: [row] });
}

module.exports = { init, sendTicketPanel, openTickets, ticketData };
