import { MetadataRoute } from 'next'
import { network } from '../config'

const title = 'Akashy.live'
const description =
  network === 'mainnet'
    ? 'Akashy.live is a block explorer with host statistics and pricing details. Akashy.live is built for Akashy, a decentralized storage network.'
    : 'Akashy.live Zen is a block explorer with host statistics and pricing details. Akashy.live Zen is built for the akashy Zen Testnet.'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: title,
    short_name: title,
    description,
    start_url: '/',
    display: 'standalone',
    background_color: '#fff',
    theme_color: '#fff',
  }
}
