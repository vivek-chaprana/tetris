import { GameConfig, Tetris } from "./tetris";

const config: GameConfig = {
  boardSize: 20,
  initalSpeed: 1,
  fps: 5,
  debug: false,
};

const game = new Tetris(config);
game.start();
