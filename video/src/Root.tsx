import React from 'react'
import { Composition } from 'remotion'
import { DURACAO, FPS } from './roteiro'
import { Tutorial } from './Tutorial'

export const Root: React.FC = () => (
  <>
    {/* Horizontal (YouTube, site, README) */}
    <Composition id="Tutorial" component={Tutorial} defaultProps={{ desfoque: 10 }} durationInFrames={DURACAO * FPS} fps={FPS} width={1920} height={1080} />
    {/* Vertical (Reels, TikTok, Shorts, Status) */}
    <Composition id="TutorialVertical" component={Tutorial} defaultProps={{ desfoque: 10 }} durationInFrames={DURACAO * FPS} fps={FPS} width={1080} height={1920} />
  </>
)
