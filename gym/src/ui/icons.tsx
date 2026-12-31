import type { ReactNode } from 'react'

type IconProps = { size?: number; strokeWidth?: number }

const icon = (paths: ReactNode, defaultStroke = 2) =>
  function Icon({ size = 24, strokeWidth = defaultStroke }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths}
      </svg>
    )
  }

export const CheckIcon = icon(<path d="M5 12.5l4.5 4.5L19 7.5" />, 3)
