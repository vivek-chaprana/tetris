import { GameConfig, Tetris } from "./tetris";

const config: GameConfig = {
  boardSize: 20,
  initalSpeed: 1,
  fps: 5,
};

const game = new Tetris(config);
game.start();
