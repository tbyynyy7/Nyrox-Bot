const { SlashCommandBuilder, EmbedBuilder, version } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("serverinfo")
    .setDescription("Display Nyrox Community server information"),

  async execute(interaction) {
    const guild = interaction.guild;
    await guild.members.fetch();

    const bots = guild.members.cache.filter((m) => m.user.bot).size;
    const humans = guild.memberCount - bots;

    const embed = new EmbedBuilder()
      .setTitle(`📊 ${guild.name}`)
      .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: "👑 Owner", value: `<@${guild.ownerId}>`, inline: true },
        { name: "📅 Created", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
        { name: "🌍 Region", value: guild.preferredLocale || "Unknown", inline: true },
        { name: "👥 Members", value: `${guild.memberCount} total (${humans} humans, ${bots} bots)`, inline: true },
        { name: "📢 Channels", value: `${guild.channels.cache.size}`, inline: true },
        { name: "🎭 Roles", value: `${guild.roles.cache.size}`, inline: true },
        { name: "😀 Emojis", value: `${guild.emojis.cache.size}`, inline: true },
        { name: "🚀 Boost Level", value: `Level ${guild.premiumTier} (${guild.premiumSubscriptionCount} boosts)`, inline: true },
        { name: "🔒 Verification", value: guild.verificationLevel.toString(), inline: true }
      )
      .setColor("#5865F2")
      .setFooter({ text: `ID: ${guild.id}` })
      .setTimestamp();

    if (guild.bannerURL()) embed.setImage(guild.bannerURL({ size: 1024 }));

    await interaction.reply({ embeds: [embed] });
  },
};
