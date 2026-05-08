const { EmbedBuilder } = require("discord.js");

module.exports = {
  name: "guildMemberRemove",
  async execute(member, client) {
    const config = client.config;
    const channel = client.channels.cache.get(config.channels.goodbye);
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setTitle("👋 Member Left")
      .setDescription(
        `**${member.user.tag}** has left **${member.guild.name}**.\nWe now have **${member.guild.memberCount}** members.`
      )
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setColor("#ED4245")
      .setTimestamp();

    await channel.send({ embeds: [embed] }).catch(() => {});
  },
};
