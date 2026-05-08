const { EmbedBuilder, AttachmentBuilder } = require("discord.js");

module.exports = {
  name: "guildMemberAdd",
  async execute(member, client) {
    const config = client.config;
    const channel = client.channels.cache.get(config.channels.welcome);
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setTitle(`👋 Welcome to Nyrox Community!`)
      .setDescription(
        [
          `Hey ${member}, welcome to **${member.guild.name}**! 🎉`,
          "",
          "📋 Please read the rules before chatting.",
          "🎭 Grab some roles to customize your experience.",
          "🎫 Need help? Open a ticket anytime!",
          "",
          `You are member **#${member.guild.memberCount}**!`,
        ].join("\n")
      )
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setColor("#5865F2")
      .setTimestamp()
      .setFooter({ text: "Nyrox Community", iconURL: member.guild.iconURL({ dynamic: true }) });

    await channel.send({ content: `${member}`, embeds: [embed] }).catch(() => {});
  },
};
