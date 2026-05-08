const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("Display information about a user")
    .addUserOption((o) =>
      o.setName("user").setDescription("User to look up").setRequired(false)
    ),

  async execute(interaction) {
    const target = interaction.options.getMember("user") || interaction.member;
    const user = target.user;

    const roles = target.roles.cache
      .filter((r) => r.id !== interaction.guild.id)
      .sort((a, b) => b.position - a.position)
      .map((r) => `${r}`)
      .slice(0, 10);

    const embed = new EmbedBuilder()
      .setTitle(`👤 ${user.tag}`)
      .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: "🆔 User ID", value: user.id, inline: true },
        { name: "🤖 Bot", value: user.bot ? "Yes" : "No", inline: true },
        { name: "📅 Account Created", value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>`, inline: true },
        { name: "📥 Joined Server", value: target.joinedAt ? `<t:${Math.floor(target.joinedTimestamp / 1000)}:D>` : "Unknown", inline: true },
        { name: "🎨 Nickname", value: target.nickname || "None", inline: true },
        { name: `🎭 Roles [${roles.length}]`, value: roles.length > 0 ? roles.join(", ") : "None" }
      )
      .setColor(target.displayHexColor || "#5865F2")
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};
