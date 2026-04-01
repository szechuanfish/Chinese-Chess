const boardElement = document.getElementById("board");
const statusText = document.getElementById("status-text");
const selectionText = document.getElementById("selection-text");
const moveList = document.getElementById("move-list");
const restartButton = document.getElementById("restart-button");
const flipButton = document.getElementById("flip-button");
const clearHistoryButton = document.getElementById("clear-history-button");
const victoryOverlay = document.getElementById("victory-overlay");
const victoryText = document.getElementById("victory-text");
const rematchButton = document.getElementById("rematch-button");

const PIECE_LABELS = {
  general: { red: "\u5E25", black: "\u5C07", name: "General" },
  advisor: { red: "\u4ED5", black: "\u58EB", name: "Advisor" },
  elephant: { red: "\u76F8", black: "\u8C61", name: "Elephant" },
  horse: { red: "\u508C", black: "\u99AC", name: "Horse" },
  chariot: { red: "\u4FE5", black: "\u8ECA", name: "Chariot" },
  cannon: { red: "\u70AE", black: "\u7832", name: "Cannon" },
  soldier: { red: "\u5175", black: "\u5352", name: "Soldier" },
};

const INITIAL_PIECES = [
  ["black", "chariot", 0, 0],
  ["black", "horse", 0, 1],
  ["black", "elephant", 0, 2],
  ["black", "advisor", 0, 3],
  ["black", "general", 0, 4],
  ["black", "advisor", 0, 5],
  ["black", "elephant", 0, 6],
  ["black", "horse", 0, 7],
  ["black", "chariot", 0, 8],
  ["black", "cannon", 2, 1],
  ["black", "cannon", 2, 7],
  ["black", "soldier", 3, 0],
  ["black", "soldier", 3, 2],
  ["black", "soldier", 3, 4],
  ["black", "soldier", 3, 6],
  ["black", "soldier", 3, 8],
  ["red", "chariot", 9, 0],
  ["red", "horse", 9, 1],
  ["red", "elephant", 9, 2],
  ["red", "advisor", 9, 3],
  ["red", "general", 9, 4],
  ["red", "advisor", 9, 5],
  ["red", "elephant", 9, 6],
  ["red", "horse", 9, 7],
  ["red", "chariot", 9, 8],
  ["red", "cannon", 7, 1],
  ["red", "cannon", 7, 7],
  ["red", "soldier", 6, 0],
  ["red", "soldier", 6, 2],
  ["red", "soldier", 6, 4],
  ["red", "soldier", 6, 6],
  ["red", "soldier", 6, 8],
];

let gameState = createInitialState();
let shakeTimerId = null;

function createInitialState() {
  return {
    pieces: INITIAL_PIECES.map(([color, type, row, col], index) => ({
      id: `${color}-${type}-${index}`,
      color,
      type,
      row,
      col,
      captured: false,
    })),
    currentPlayer: "red",
    selectedPieceId: null,
    legalMoves: [],
    blockedMoves: [],
    moveHistory: [],
    winner: null,
    flipped: false,
    shakingPieceId: null,
  };
}

function clonePieces(pieces) {
  return pieces.map((piece) => ({ ...piece }));
}

function pieceAt(pieces, row, col) {
  return pieces.find((piece) => !piece.captured && piece.row === row && piece.col === col) || null;
}

function inBounds(row, col) {
  return row >= 0 && row < 10 && col >= 0 && col < 9;
}

function palaceContains(color, row, col) {
  const rowMin = color === "red" ? 7 : 0;
  const rowMax = color === "red" ? 9 : 2;
  return row >= rowMin && row <= rowMax && col >= 3 && col <= 5;
}

function crossedRiver(color, row) {
  return color === "red" ? row <= 4 : row >= 5;
}

function forwardDirection(color) {
  return color === "red" ? -1 : 1;
}

function otherColor(color) {
  return color === "red" ? "black" : "red";
}

function findGeneral(pieces, color) {
  return pieces.find((piece) => !piece.captured && piece.type === "general" && piece.color === color) || null;
}

function generalsFacing(pieces) {
  const redGeneral = findGeneral(pieces, "red");
  const blackGeneral = findGeneral(pieces, "black");

  if (!redGeneral || !blackGeneral || redGeneral.col !== blackGeneral.col) {
    return false;
  }

  const minRow = Math.min(redGeneral.row, blackGeneral.row);
  const maxRow = Math.max(redGeneral.row, blackGeneral.row);
  for (let row = minRow + 1; row < maxRow; row += 1) {
    if (pieceAt(pieces, row, redGeneral.col)) {
      return false;
    }
  }

  return true;
}

function isInCheck(pieces, color) {
  const general = findGeneral(pieces, color);
  if (!general) {
    return true;
  }

  if (generalsFacing(pieces)) {
    return true;
  }

  const enemyPieces = pieces.filter((piece) => !piece.captured && piece.color !== color);
  return enemyPieces.some((piece) =>
    getPseudoLegalMoves(piece, pieces).some((move) => move.row === general.row && move.col === general.col)
  );
}

function applyMoveToPieces(pieces, pieceId, row, col) {
  const nextPieces = clonePieces(pieces);
  const movingPiece = nextPieces.find((piece) => piece.id === pieceId);
  const targetPiece = nextPieces.find((piece) => !piece.captured && piece.row === row && piece.col === col);

  if (!movingPiece) {
    return nextPieces;
  }

  if (targetPiece && targetPiece.id !== movingPiece.id) {
    targetPiece.captured = true;
  }

  movingPiece.row = row;
  movingPiece.col = col;

  return nextPieces;
}

function getPseudoLegalMoves(piece, pieces) {
  const moves = [];

  switch (piece.type) {
    case "general": {
      const steps = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];

      for (const [dr, dc] of steps) {
        const row = piece.row + dr;
        const col = piece.col + dc;
        if (!inBounds(row, col) || !palaceContains(piece.color, row, col)) {
          continue;
        }
        const occupant = pieceAt(pieces, row, col);
        if (!occupant || occupant.color !== piece.color) {
          moves.push({ row, col, capture: Boolean(occupant) });
        }
      }

      let rayRow = piece.row + forwardDirection(piece.color);
      while (inBounds(rayRow, piece.col)) {
        const occupant = pieceAt(pieces, rayRow, piece.col);
        if (occupant) {
          if (occupant.type === "general" && occupant.color !== piece.color) {
            moves.push({ row: rayRow, col: piece.col, capture: true });
          }
          break;
        }
        rayRow += forwardDirection(piece.color);
      }
      break;
    }
    case "advisor": {
      const diagonals = [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ];

      for (const [dr, dc] of diagonals) {
        const row = piece.row + dr;
        const col = piece.col + dc;
        if (!inBounds(row, col) || !palaceContains(piece.color, row, col)) {
          continue;
        }
        const occupant = pieceAt(pieces, row, col);
        if (!occupant || occupant.color !== piece.color) {
          moves.push({ row, col, capture: Boolean(occupant) });
        }
      }
      break;
    }
    case "elephant": {
      const diagonals = [
        [-2, -2],
        [-2, 2],
        [2, -2],
        [2, 2],
      ];

      for (const [dr, dc] of diagonals) {
        const row = piece.row + dr;
        const col = piece.col + dc;
        const eyeRow = piece.row + dr / 2;
        const eyeCol = piece.col + dc / 2;
        const riverBlocked = piece.color === "red" ? row < 5 : row > 4;
        if (!inBounds(row, col) || riverBlocked || pieceAt(pieces, eyeRow, eyeCol)) {
          continue;
        }
        const occupant = pieceAt(pieces, row, col);
        if (!occupant || occupant.color !== piece.color) {
          moves.push({ row, col, capture: Boolean(occupant) });
        }
      }
      break;
    }
    case "horse": {
      const patterns = [
        { leg: [-1, 0], jump: [-2, -1] },
        { leg: [-1, 0], jump: [-2, 1] },
        { leg: [1, 0], jump: [2, -1] },
        { leg: [1, 0], jump: [2, 1] },
        { leg: [0, -1], jump: [-1, -2] },
        { leg: [0, -1], jump: [1, -2] },
        { leg: [0, 1], jump: [-1, 2] },
        { leg: [0, 1], jump: [1, 2] },
      ];

      for (const pattern of patterns) {
        const legRow = piece.row + pattern.leg[0];
        const legCol = piece.col + pattern.leg[1];
        const row = piece.row + pattern.jump[0];
        const col = piece.col + pattern.jump[1];
        if (!inBounds(row, col) || pieceAt(pieces, legRow, legCol)) {
          continue;
        }
        const occupant = pieceAt(pieces, row, col);
        if (!occupant || occupant.color !== piece.color) {
          moves.push({ row, col, capture: Boolean(occupant) });
        }
      }
      break;
    }
    case "chariot": {
      addSlidingMoves(piece, pieces, moves, [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]);
      break;
    }
    case "cannon": {
      addCannonMoves(piece, pieces, moves);
      break;
    }
    case "soldier": {
      const deltas = [[forwardDirection(piece.color), 0]];
      if (crossedRiver(piece.color, piece.row)) {
        deltas.push([0, -1], [0, 1]);
      }

      for (const [dr, dc] of deltas) {
        const row = piece.row + dr;
        const col = piece.col + dc;
        if (!inBounds(row, col)) {
          continue;
        }
        const occupant = pieceAt(pieces, row, col);
        if (!occupant || occupant.color !== piece.color) {
          moves.push({ row, col, capture: Boolean(occupant) });
        }
      }
      break;
    }
    default:
      break;
  }

  return moves;
}

function addSlidingMoves(piece, pieces, moves, directions) {
  for (const [dr, dc] of directions) {
    let row = piece.row + dr;
    let col = piece.col + dc;

    while (inBounds(row, col)) {
      const occupant = pieceAt(pieces, row, col);
      if (!occupant) {
        moves.push({ row, col, capture: false });
      } else {
        if (occupant.color !== piece.color) {
          moves.push({ row, col, capture: true });
        }
        break;
      }

      row += dr;
      col += dc;
    }
  }
}

function addCannonMoves(piece, pieces, moves) {
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (const [dr, dc] of directions) {
    let row = piece.row + dr;
    let col = piece.col + dc;
    let jumped = false;

    while (inBounds(row, col)) {
      const occupant = pieceAt(pieces, row, col);

      if (!jumped) {
        if (!occupant) {
          moves.push({ row, col, capture: false });
        } else {
          jumped = true;
        }
      } else if (occupant) {
        if (occupant.color !== piece.color) {
          moves.push({ row, col, capture: true });
        }
        break;
      }

      row += dr;
      col += dc;
    }
  }
}

function getLegalMoves(piece, pieces) {
  return getPseudoLegalMoves(piece, pieces).filter((move) => {
    const nextPieces = applyMoveToPieces(pieces, piece.id, move.row, move.col);
    return !isInCheck(nextPieces, piece.color);
  });
}

function getPinnedMoves(piece, pieces) {
  const pseudoMoves = getPseudoLegalMoves(piece, pieces);

  return pseudoMoves.filter((move) => {
    const nextPieces = applyMoveToPieces(pieces, piece.id, move.row, move.col);
    return isInCheck(nextPieces, piece.color);
  });
}

function getBlockedMoves(piece, pieces) {
  const blockedMoves = [];

  if (piece.type === "horse") {
    const patterns = [
      { leg: [-1, 0], jump: [-2, -1], reason: "Horse leg blocked" },
      { leg: [-1, 0], jump: [-2, 1], reason: "Horse leg blocked" },
      { leg: [1, 0], jump: [2, -1], reason: "Horse leg blocked" },
      { leg: [1, 0], jump: [2, 1], reason: "Horse leg blocked" },
      { leg: [0, -1], jump: [-1, -2], reason: "Horse leg blocked" },
      { leg: [0, -1], jump: [1, -2], reason: "Horse leg blocked" },
      { leg: [0, 1], jump: [-1, 2], reason: "Horse leg blocked" },
      { leg: [0, 1], jump: [1, 2], reason: "Horse leg blocked" },
    ];

    for (const pattern of patterns) {
      const row = piece.row + pattern.jump[0];
      const col = piece.col + pattern.jump[1];
      const legRow = piece.row + pattern.leg[0];
      const legCol = piece.col + pattern.leg[1];

      if (inBounds(row, col) && pieceAt(pieces, legRow, legCol)) {
        blockedMoves.push({ row, col, reason: pattern.reason });
      }
    }
  }

  if (piece.type === "elephant") {
    const diagonals = [
      [-2, -2],
      [-2, 2],
      [2, -2],
      [2, 2],
    ];

    for (const [dr, dc] of diagonals) {
      const row = piece.row + dr;
      const col = piece.col + dc;
      const eyeRow = piece.row + dr / 2;
      const eyeCol = piece.col + dc / 2;

      if (!inBounds(row, col)) {
        continue;
      }

      if (pieceAt(pieces, eyeRow, eyeCol)) {
        blockedMoves.push({ row, col, reason: "Elephant eye blocked" });
        continue;
      }

      const riverBlocked = piece.color === "red" ? row < 5 : row > 4;
      if (riverBlocked) {
        blockedMoves.push({ row, col, reason: "Elephant cannot cross the river" });
      }
    }
  }

  return blockedMoves.filter(
    (move, index, list) => list.findIndex((candidate) => candidate.row === move.row && candidate.col === move.col) === index
  );
}

function hasAnyLegalMove(pieces, color) {
  return pieces
    .filter((piece) => !piece.captured && piece.color === color)
    .some((piece) => getLegalMoves(piece, pieces).length > 0);
}

function boardCoordinates(row, col) {
  return gameState.flipped ? { row: 9 - row, col: 8 - col } : { row, col };
}

function renderBoard() {
  boardElement.innerHTML = "";

  for (let viewRow = 0; viewRow < 10; viewRow += 1) {
    for (let viewCol = 0; viewCol < 9; viewCol += 1) {
      const logical = boardCoordinates(viewRow, viewCol);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.row = String(logical.row);
      cell.dataset.col = String(logical.col);
      cell.style.left = `calc(${(viewCol / 8) * 100}% + 0px)`;
      cell.style.top = `calc(${(viewRow / 9) * 100}% + 0px)`;

      const piece = pieceAt(gameState.pieces, logical.row, logical.col);
      const isSelected =
        gameState.selectedPieceId && piece && piece.id === gameState.selectedPieceId;
      const move = gameState.legalMoves.find(
        (candidate) => candidate.row === logical.row && candidate.col === logical.col
      );
      const blockedMove = gameState.blockedMoves.find(
        (candidate) => candidate.row === logical.row && candidate.col === logical.col
      );

      if (isSelected) {
        cell.classList.add("selected");
      }
      if (move) {
        cell.classList.add(move.capture ? "capture" : "target");
      } else if (blockedMove) {
        cell.classList.add("blocked");
      }

      cell.addEventListener("click", () => handleCellClick(logical.row, logical.col));

      if (piece) {
        const pieceButton = document.createElement("div");
        pieceButton.className = `piece ${piece.color}`;
        if (piece.id === gameState.shakingPieceId) {
          pieceButton.classList.add("shake");
        }
        if (piece.color === gameState.currentPlayer && !gameState.winner) {
          pieceButton.classList.add("selectable");
        }
        pieceButton.textContent = PIECE_LABELS[piece.type][piece.color];
        pieceButton.title = `${capitalize(piece.color)} ${PIECE_LABELS[piece.type].name}`;
        cell.appendChild(pieceButton);
      }

      boardElement.appendChild(cell);
    }
  }
}

function renderSidebar() {
  const selectedPiece = gameState.pieces.find((piece) => piece.id === gameState.selectedPieceId) || null;
  selectionText.textContent = selectedPiece
    ? `${capitalize(selectedPiece.color)} ${PIECE_LABELS[selectedPiece.type].name}`
    : "None";

  moveList.innerHTML = "";
  gameState.moveHistory.forEach((entry) => {
    const item = document.createElement("li");
    const actor = document.createElement("span");
    actor.className = `history-piece ${entry.actorColor}`;
    actor.textContent = `${capitalize(entry.actorColor)} ${entry.actorName}`;
    item.appendChild(actor);

    const connector = document.createElement("span");
    connector.textContent = entry.capture ? " captured " : " moved ";
    item.appendChild(connector);

    if (entry.capture) {
      const target = document.createElement("span");
      target.className = `history-piece ${entry.targetColor}`;
      target.textContent = `${capitalize(entry.targetColor)} ${entry.targetName}`;
      item.appendChild(target);

      const coords = document.createElement("span");
      coords.textContent = ` (${entry.fromText} -> ${entry.toText})`;
      item.appendChild(coords);
    } else {
      const coords = document.createElement("span");
      coords.textContent = `${entry.fromText} -> ${entry.toText}`;
      item.appendChild(coords);
    }

    moveList.appendChild(item);
  });

  moveList.scrollTop = moveList.scrollHeight;
}

function renderStatus() {
  if (gameState.winner) {
    statusText.textContent = `${capitalize(gameState.winner)} wins`;
    return;
  }

  const current = gameState.currentPlayer;
  const inCheck = isInCheck(gameState.pieces, current);
  statusText.textContent = `${capitalize(current)} to move${inCheck ? " - check" : ""}`;
}

function render() {
  renderBoard();
  renderSidebar();
  renderStatus();
  renderVictoryOverlay();
}

function renderVictoryOverlay() {
  if (!gameState.winner) {
    victoryOverlay.classList.add("hidden");
    victoryText.textContent = "";
    victoryText.className = "victory-text";
    return;
  }

  victoryOverlay.classList.remove("hidden");
  victoryText.textContent = `${capitalize(gameState.winner)} Victory`;
  victoryText.className = `victory-text ${gameState.winner}`;
}

function clearSelection() {
  gameState.selectedPieceId = null;
  gameState.legalMoves = [];
  gameState.blockedMoves = [];
}

function selectPiece(piece) {
  const legalMoves = getLegalMoves(piece, gameState.pieces);
  const pinnedMoves = getPinnedMoves(piece, gameState.pieces);

  gameState.selectedPieceId = piece.id;
  gameState.legalMoves = legalMoves;
  gameState.blockedMoves = getBlockedMoves(piece, gameState.pieces).filter(
    (blockedMove) =>
      !legalMoves.some(
        (legalMove) => legalMove.row === blockedMove.row && legalMove.col === blockedMove.col
      )
  );

  if (!legalMoves.length && pinnedMoves.length) {
    triggerShake(piece.id);
    statusText.textContent = `${capitalize(piece.color)} ${PIECE_LABELS[piece.type].name} is pinned`;
  }
}

function triggerShake(pieceId) {
  gameState.shakingPieceId = pieceId;
  renderBoard();

  if (shakeTimerId) {
    clearTimeout(shakeTimerId);
  }

  shakeTimerId = window.setTimeout(() => {
    gameState.shakingPieceId = null;
    renderBoard();
    shakeTimerId = null;
  }, 320);
}

function handleCellClick(row, col) {
  if (gameState.winner) {
    return;
  }

  const clickedPiece = pieceAt(gameState.pieces, row, col);
  const selectedPiece = gameState.pieces.find((piece) => piece.id === gameState.selectedPieceId) || null;
  const move = gameState.legalMoves.find((candidate) => candidate.row === row && candidate.col === col);
  const blockedMove = gameState.blockedMoves.find((candidate) => candidate.row === row && candidate.col === col);

  if (selectedPiece && move) {
    executeMove(selectedPiece, row, col);
    return;
  }

  if (selectedPiece && blockedMove) {
    triggerShake(selectedPiece.id);
    statusText.textContent = blockedMove.reason;
    return;
  }

  if (clickedPiece && clickedPiece.color === gameState.currentPlayer) {
    selectPiece(clickedPiece);
  } else {
    clearSelection();
  }

  render();
}

function executeMove(piece, row, col) {
  const target = pieceAt(gameState.pieces, row, col);
  const from = { row: piece.row, col: piece.col };

  gameState.pieces = applyMoveToPieces(gameState.pieces, piece.id, row, col);
  const movedPiece = gameState.pieces.find((candidate) => candidate.id === piece.id);
  const enemyColor = otherColor(piece.color);
  const enemyGeneral = findGeneral(gameState.pieces, enemyColor);

  gameState.moveHistory.push(formatMove(movedPiece, from, { row, col }, target));
  gameState.currentPlayer = enemyColor;
  clearSelection();

  if (!enemyGeneral || !hasAnyLegalMove(gameState.pieces, enemyColor)) {
    gameState.winner = piece.color;
  }

  render();
}

function formatMove(piece, from, to, target) {
  return {
    actorColor: piece.color,
    actorName: PIECE_LABELS[piece.type].name,
    fromText: coordLabel(from.row, from.col),
    toText: coordLabel(to.row, to.col),
    capture: Boolean(target),
    targetColor: target ? target.color : null,
    targetName: target ? PIECE_LABELS[target.type].name : null,
  };
}

function coordLabel(row, col) {
  return `${String.fromCharCode(65 + col)}${10 - row}`;
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

restartButton.addEventListener("click", () => {
  gameState = createInitialState();
  render();
});

rematchButton.addEventListener("click", () => {
  gameState = createInitialState();
  render();
});

flipButton.addEventListener("click", () => {
  gameState.flipped = !gameState.flipped;
  render();
});

clearHistoryButton.addEventListener("click", () => {
  gameState.moveHistory = [];
  renderSidebar();
});

render();
