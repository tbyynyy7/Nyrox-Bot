/**
 * 🎵 Music System — Nyrox Community
 * Powered by discord-player v6
 * Features: Play, queue, skip, stop, pause, resume, volume, nowplaying, loop, shuffle
 */

const { EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require("discord.js");

let player = null;

function init(client) {
  const config = client.config;

  try {
    const { Player, QueryType } = require("discord-player");
    const { YoutubeiExtractor } = require("discord-player-youtubei");

    player = new Player(client, {
      ytdlOptions: {
        quality: "highestaudio",
        highWaterMark: 1 << 25,
      },
    });

    player.extractors.register(YoutubeiExtractor, {});

    player.events.on("playerStart", (queue, track) => {
      const embed = new EmbedBuilder()
        .setTitle("🎵 Now Playing")
        .setDescription(`**[${track.title}](${track.url})**`)
        .addFields(
          { name: "Author", value: track.author, inline: true },
          { name: "Duration", value: track.duration, inline: true },
          { name: "Requested by", value: `${track.requestedBy}`, inline: true }
        )
        .setThumbnail(track.thumbnail)
        .setColor("#5865F2")
        .setFooter({ text: `Queue: ${queue.tracks.size} remaining` });

      const controls = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("music_pause")
          .setEmoji("⏸️")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("music_skip")
          .setEmoji("⏭️")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("music_stop")
          .setEmoji("⏹️")
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("music_loop")
          .setEmoji("🔁")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("music_shuffle")
          .setEmoji("🔀")
          .setStyle(ButtonStyle.Secondary)
      );

      queue.metadata.channel.send({ embeds: [embed], components: [controls] });
    });

    player.events.on("emptyQueue", (queue) => {
      queue.metadata.channel.send({
        embeds: [
          new EmbedBuilder()
            .setDescription("✅ Queue finished! Add more songs with `/play`.")
            .setColor("#57F287"),
        ],
      });
    });

    player.events.on("error", (queue, err) => {
      console.error("🎵 Music Error:", err);
      queue.metadata.channel.send({ content: "❌ Music error: " + err.message }).catch(() => {});
    });

    // Music button controls
    client.on("systemInteraction", async (interaction) => {
      if (!interaction.customId.startsWith("music_")) return;

      const queue = player.nodes.get(interaction.guild);
      if (!queue) {
        return interaction.reply({ content: "❌ Nothing is playing.", ephemeral: true });
      }

      if (interaction.customId === "music_pause") {
        if (queue.node.isPaused()) {
          queue.node.resume();
          return interaction.reply({ content: "▶️ Resumed!", ephemeral: true });
        } else {
          queue.node.pause();
          return interaction.reply({ content: "⏸️ Paused!", ephemeral: true });
        }
      }

      if (interaction.customId === "music_skip") {
        queue.node.skip();
        return interaction.reply({ content: "⏭️ Skipped!", ephemeral: true });
      }

      if (interaction.customId === "music_stop") {
        queue.delete();
        return interaction.reply({ content: "⏹️ Stopped and cleared queue!", ephemeral: true });
      }

      if (interaction.customId === "music_loop") {
        const { QueueRepeatMode } = require("discord-player");
        const mode =
          queue.repeatMode === QueueRepeatMode.OFF
            ? QueueRepeatMode.TRACK
            : QueueRepeatMode.OFF;
        queue.setRepeatMode(mode);
        return interaction.reply({
          content: mode === QueueRepeatMode.TRACK ? "🔁 Loop enabled!" : "🔁 Loop disabled!",
          ephemeral: true,
        });
      }

      if (interaction.customId === "music_shuffle") {
        queue.tracks.shuffle();
        return interaction.reply({ content: "🔀 Queue shuffled!", ephemeral: true });
      }
    });

    console.log("  🎵 Music system loaded (discord-player)");
  } catch (err) {
    console.warn(
      "  ⚠️  Music system disabled — install: npm install discord-player discord-player-youtubei"
    );
  }
}

function getPlayer() {
  return player;
}

module.exports = { init, getPlayer };
