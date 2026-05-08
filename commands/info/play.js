const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { getPlayer } = require("../../systems/music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("play")
    .setDescription("Play a song or playlist")
    .addStringOption((o) =>
      o.setName("query").setDescription("Song name or URL").setRequired(true)
    ),

  async execute(interaction) {
    const player = getPlayer();
    if (!player) {
      return interaction.reply({
        content: "❌ Music system is not available. Install discord-player.",
        ephemeral: true,
      });
    }

    const member = interaction.member;
    const vc = member.voice?.channel;
    if (!vc) {
      return interaction.reply({
        content: "❌ You must be in a voice channel!",
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    const query = interaction.options.getString("query");

    try {
      const { useMainPlayer, QueryType } = require("discord-player");
      const { track } = await player.play(vc, query, {
        nodeOptions: {
          metadata: { channel: interaction.channel },
          selfDeaf: true,
          volume: interaction.client.config.music?.defaultVolume || 80,
          leaveOnEmpty: true,
          leaveOnEmptyDelay: 30000,
          leaveOnEnd: true,
          leaveOnEndDelay: 60000,
        },
        requestedBy: interaction.user,
      });

      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle("🎵 Added to Queue")
            .setDescription(`**[${track.title}](${track.url})**`)
            .addFields(
              { name: "Author", value: track.author, inline: true },
              { name: "Duration", value: track.duration, inline: true }
            )
            .setThumbnail(track.thumbnail)
            .setColor("#5865F2"),
        ],
      });
    } catch (err) {
      await interaction.editReply({
        content: `❌ Error: ${err.message}`,
      });
    }
  },
};
