import type { Color, PieceSymbol } from 'chess.js';
import type { PieceSetId } from '../types';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: Color;
  pieceSet?: PieceSetId;
  className?: string;
}

const PIECE_LABEL: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export function ChessPieceSvg({
  type,
  color,
  pieceSet = 'classic',
  className = 'h-[82%] w-[82%]',
}: ChessPieceSvgProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#fbf8f1' : '#252b3b';
  const stroke = isWhite ? '#2c3242' : '#141824';
  const detail = isWhite ? '#2c3242' : '#d8ceb8';
  const label = `${isWhite ? 'White' : 'Black'} ${PIECE_LABEL[type]}`;

  if (pieceSet === 'royal') {
    const royalFill = isWhite ? '#fdfaf2' : '#212636';
    const royalStroke = isWhite ? '#5e4926' : '#0f121c';
    const goldTrim = isWhite ? '#b58d42' : '#d3bc8e';

    return (
      <svg viewBox="0 0 45 45" className={className} role="img" aria-label={label}>
        {type === 'p' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.65" strokeLinejoin="round">
            <circle cx="22.5" cy="12" r="4.3" />
            <path d="M18 17.5h9l-1.5 6.5h-6z" />
            <path d="M13 37.5c0-5.8 4.2-10.2 9.5-10.2S32 31.7 32 37.5H13z" />
            <path d="M17.2 19.5h10.6" stroke={goldTrim} strokeWidth="1.5" strokeLinecap="round" />
            <rect x="11" y="36" width="23" height="3.2" rx="1.6" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}

        {type === 'r' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.65" strokeLinejoin="round">
            <path d="M11 9.5h4.5v3.5h4.5V9.5h5V13h4.5V9.5H34v7.5l-2.5 2.5v13.5l2.5 3v3H11v-3l2.5-3V19.5L11 17V9.5z" />
            <path d="M13.5 19.5h18M13.5 33h18" stroke={goldTrim} strokeWidth="1.5" fill="none" />
            <rect x="10.5" y="35.8" width="24" height="3.2" rx="1.4" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}

        {type === 'n' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.65" strokeLinejoin="round">
            <path d="M13.5 36.5h20.5v-2.5l-2.5-2c1.5-10.5-1.5-20-10-23l-2-3.5-2 3.5-7 7.5 2 3.5 5-2 1.5 2.5c-4 3-7 7.5-7 13.5l1.5 2.5z" />
            <path d="M21.5 9.5c4.5 3.5 6.8 9.8 6.3 18.5" stroke={goldTrim} strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <circle cx="17" cy="15.5" r="1.2" fill={goldTrim} stroke="none" />
            <rect x="11" y="35.8" width="23" height="3.2" rx="1.4" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}

        {type === 'b' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.65" strokeLinejoin="round">
            <circle cx="22.5" cy="7.8" r="2.5" fill={goldTrim} />
            <path d="M22.5 10.8c-6.5 4.2-8.5 11.2-5.5 18h11c3-6.8 1-13.8-5.5-18z" />
            <path d="M22.5 15.8v7M19 19.3h7" stroke={goldTrim} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M14.5 35.5l2.5-6.7h11l2.5 6.7z" />
            <rect x="11" y="35.8" width="23" height="3.2" rx="1.4" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}

        {type === 'q' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.6" strokeLinejoin="round">
            <circle cx="7.5" cy="13.5" r="2.2" fill={goldTrim} />
            <circle cx="14.5" cy="9.5" r="2.2" fill={goldTrim} />
            <circle cx="22.5" cy="8" r="2.4" fill={goldTrim} />
            <circle cx="30.5" cy="9.5" r="2.2" fill={goldTrim} />
            <circle cx="37.5" cy="13.5" r="2.2" fill={goldTrim} />
            <path d="M12 34L8.5 15.8l6.8 9.4 1.2-13.2 6 12.6 6-12.6 1.2 13.2 6.8-9.4L33 34z" />
            <path d="M13 31.5h19" stroke={goldTrim} strokeWidth="1.4" />
            <rect x="10.5" y="35" width="24" height="3.8" rx="1.6" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}

        {type === 'k' && (
          <g fill={royalFill} stroke={royalStroke} strokeWidth="1.65" strokeLinejoin="round">
            <path d="M22.5 5.5v7.5M18.8 9.2h7.4" stroke={goldTrim} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M13.5 34c-4-4-5-11.5-1.5-16 3-3.5 8-1.5 10.5 3.5 2.5-5 7.5-7 10.5-3.5 3.5 4.5 2.5 12-1.5 16z" />
            <path d="M14.5 31.5h16" stroke={goldTrim} strokeWidth="1.4" />
            <rect x="10.5" y="35" width="24" height="3.8" rx="1.6" fill={goldTrim} stroke={royalStroke} strokeWidth="1.2" />
          </g>
        )}
      </svg>
    );
  }

  if (pieceSet === 'alpha') {
    const alphaFill = isWhite ? '#ffffff' : '#1b202b';
    const alphaStroke = isWhite ? '#1b202b' : '#0b0e14';
    const alphaDetail = isWhite ? '#1b202b' : '#f1ede4';

    return (
      <svg viewBox="0 0 45 45" className={className} role="img" aria-label={label}>
        {type === 'p' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.9" strokeLinejoin="round">
            <circle cx="22.5" cy="13" r="4.8" />
            <path d="M17.5 19.5h10c-1 5 2 8.5 5 12.5v6.5h-20V32c3-4 6-7.5 5-12.5z" />
          </g>
        )}

        {type === 'r' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.9" strokeLinejoin="round">
            <path d="M10.5 10h5v4h4.5v-4h5v4h4.5v-4h5v7.5l-3 3v12l3 3v3h-24v-3l3-3v-12l-3-3V10z" />
            <path d="M14 21h17M14 32.5h17" stroke={alphaDetail} strokeWidth="1.4" fill="none" />
          </g>
        )}

        {type === 'n' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.9" strokeLinejoin="round">
            <path d="M11 38.5h23v-4c0-9-2-19.5-10-23.5l-2-4-2.5 3.5-8.5 8 2.5 4 5.5-2.5 1.5 2.5c-4.5 3-7 7.5-7 13.5l-2.5 2.5z" />
            <circle cx="17.5" cy="16" r="1.2" fill={alphaDetail} stroke="none" />
          </g>
        )}

        {type === 'b' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.9" strokeLinejoin="round">
            <circle cx="22.5" cy="8" r="2.6" />
            <path d="M22.5 11.5c-7 4-9 11-6 18h12c3-7 1-14-6-18z" />
            <path d="M18.5 20.5l8 0M22.5 16.5v8" stroke={alphaDetail} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12 38.5l3-7h15l3 7z" />
          </g>
        )}

        {type === 'q' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M11.5 33L7.5 13l7.5 9.5 3-12 4.5 11.5L27 10.5l3 12L37.5 13l-4 20z" />
            <circle cx="7.5" cy="11.5" r="2" />
            <circle cx="18" cy="9" r="2" />
            <circle cx="27" cy="9" r="2" />
            <circle cx="37.5" cy="11.5" r="2" />
            <rect x="11" y="34" width="23" height="4.5" rx="1.2" />
          </g>
        )}

        {type === 'k' && (
          <g fill={alphaFill} stroke={alphaStroke} strokeWidth="1.9" strokeLinejoin="round">
            <path d="M22.5 6v7M19 9.5h7" stroke={alphaStroke} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M12.5 33.5c-4-4-4.5-11.5-1-16 3-3.5 8.5-1.5 11 4 2.5-5.5 8-7.5 11-4 3.5 4.5 3 12-1 16z" />
            <rect x="11" y="34" width="23" height="4.5" rx="1.2" />
          </g>
        )}
      </svg>
    );
  }

  if (pieceSet === 'neo') {
    const neoFill = isWhite ? '#ffffff' : '#1f2636';
    const neoStroke = isWhite ? '#2e3545' : '#0f1420';
    const neoDetail = isWhite ? '#2e3545' : '#e2d9c5';

    return (
      <svg viewBox="0 0 45 45" className={className} role="img" aria-label={label}>
        {type === 'p' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.7" strokeLinejoin="round">
            <circle cx="22.5" cy="13.5" r="4.5" />
            <path d="M17.5 19.5h10l-1.5 6.5h-7z" />
            <path d="M13 38c0-6 4.2-10.5 9.5-10.5S32 32 32 38H13z" />
            <rect x="11" y="36.5" width="23" height="3" rx="1.5" />
          </g>
        )}

        {type === 'r' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.7" strokeLinejoin="round">
            <path d="M11 10h4.5v3.5h4.5V10h5v3.5h4.5V10H34v7.5l-2.5 2.5v13l2.5 3v3H11v-3l2.5-3V20L11 17.5V10z" />
            <path d="M14 20h17M14 33h17" stroke={neoDetail} strokeWidth="1.2" fill="none" />
          </g>
        )}

        {type === 'n' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.7" strokeLinejoin="round">
            <path d="M13.5 38.5h20.5v-3.5l-2.5-2c1.5-10.5-1.5-20-10-23l-2-3.5-2 3.5-7 7.5 2 3.5 5-2 1.5 2.5c-4 3-7 7.5-7 13.5l1.5 3.5z" />
            <circle cx="17" cy="15.5" r="1.1" fill={neoDetail} stroke="none" />
          </g>
        )}

        {type === 'b' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.7" strokeLinejoin="round">
            <circle cx="22.5" cy="8.5" r="2.4" />
            <path d="M22.5 11.5c-6.5 4.2-8.5 10.8-5.5 17.5h11c3-6.7 1-13.3-5.5-17.5z" />
            <path d="M19.5 18.5l6 6M25.5 18.5l-6 6" stroke={neoDetail} strokeWidth="1.4" strokeLinecap="round" />
            <rect x="12" y="35.5" width="21" height="3.5" rx="1.7" />
            <path d="M15 35.5l2-6.5h11l2 6.5z" />
          </g>
        )}

        {type === 'q' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.65" strokeLinejoin="round">
            <circle cx="8" cy="14" r="2" />
            <circle cx="15" cy="10" r="2" />
            <circle cx="22.5" cy="8.5" r="2.1" />
            <circle cx="30" cy="10" r="2" />
            <circle cx="37" cy="14" r="2" />
            <path d="M12.5 33.5L9 16l6.5 9.5L16.5 12l6 12.5L28.5 12l1 13.5L36 16l-3.5 17.5z" />
            <rect x="11" y="34.5" width="23" height="4" rx="1.8" />
          </g>
        )}

        {type === 'k' && (
          <g fill={neoFill} stroke={neoStroke} strokeWidth="1.7" strokeLinejoin="round">
            <path d="M22.5 6.5v7M19 10h7" stroke={neoStroke} strokeWidth="2.1" strokeLinecap="round" />
            <path d="M14 34c-4-4-5-11.5-1.5-16 3-3.5 8-1.5 10 3.5 2-5 7-7 10-3.5 3.5 4.5 2.5 12-1.5 16z" />
            <rect x="11.5" y="34.5" width="22" height="4" rx="1.8" />
          </g>
        )}
      </svg>
    );
  }

  if (pieceSet === 'minimal') {
    const minFill = isWhite ? '#f8f4eb' : '#262d3d';
    const minStroke = isWhite ? '#2c3242' : '#121622';
    const minAccent = isWhite ? '#2c3242' : '#e4dac5';

    return (
      <svg viewBox="0 0 45 45" className={className} role="img" aria-label={label}>
        {type === 'p' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <circle cx="22.5" cy="15.5" r="5" />
            <path d="M15 37.5l3.5-13.5h8L30 37.5z" />
          </g>
        )}

        {type === 'r' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M12.5 11h4.5v3h3.5v-3h4v3h3.5v-3h4.5v8h-3v18.5h-14V19h-3z" />
            <path d="M12 37.5h21" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}

        {type === 'n' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M14 37.5V27l-4.5-3.5 3.5-8.5 7.5-5.5 3.5 4.5 6.5 1.5-2 7 3.5 15z" />
            <circle cx="18" cy="16.5" r="1.2" fill={minAccent} stroke="none" />
          </g>
        )}

        {type === 'b' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <circle cx="22.5" cy="9" r="2.2" />
            <path d="M22.5 12L14 29.5h17z" />
            <path d="M13 37.5l2-5.5h15l2 5.5z" />
            <path d="M22.5 19v6M19.5 22h6" stroke={minAccent} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {type === 'q' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M9.5 15l5.5 11 7.5-15 7.5 15 5.5-11-3.5 22.5h-19z" />
            <circle cx="9.5" cy="13" r="1.8" />
            <circle cx="22.5" cy="9" r="2" />
            <circle cx="35.5" cy="13" r="1.8" />
          </g>
        )}

        {type === 'k' && (
          <g fill={minFill} stroke={minStroke} strokeWidth="1.8" strokeLinejoin="round">
            <path d="M22.5 7v7M19 10.5h7" stroke={minStroke} strokeWidth="2" strokeLinecap="round" />
            <path d="M13 18h19l-3 19.5H16z" />
            <path d="M18.5 25h8" stroke={minAccent} strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      role="img"
      aria-label={label}
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {type === 'r' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          {!isWhite && (
            <>
              <path d="M12.5 31.5h20" stroke={detail} strokeWidth="1" fill="none" />
              <path d="M14 29.5h17" stroke={detail} strokeWidth="1" fill="none" />
              <path d="M14 17h17" stroke={detail} strokeWidth="1" fill="none" />
            </>
          )}
        </g>
      )}

      {type === 'n' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="0.9" fill={detail} stroke="none" />
          <path
            d="M9.5 25.5a0.5 0.5 0 1 1-1 0 0.5 0.5 0 1 1 1 0z"
            fill={detail}
            stroke="none"
          />
        </g>
      )}

      {type === 'b' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detail} strokeWidth="1.4" fill="none" />
        </g>
      )}

      {type === 'q' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="12" r="2.4" />
          <circle cx="14" cy="9" r="2.4" />
          <circle cx="22.5" cy="8" r="2.4" />
          <circle cx="31" cy="9" r="2.4" />
          <circle cx="39" cy="12" r="2.4" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" stroke={detail} strokeWidth="1.2" fill="none" />
        </g>
      )}

      {type === 'k' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 11.63V6M20 8h5" stroke={stroke} strokeWidth="1.8" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" stroke={detail} strokeWidth="1.2" fill="none" />
        </g>
      )}
    </svg>
  );
}
