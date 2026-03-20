import { ExplorerHost } from '@siafoundation/explored-types'
import { to } from '@siafoundation/request'
import { getExplored } from './explored'
import { sectorsToBytes } from '@siafoundation/units'
import { formToJSON } from 'axios'

const weights = {
  age: 0.3,
  uptime: 0.3,
  downloadPrice: 0.1,
  uploadPrice: 0.1,
  storagePrice: 0.1,
  usedStorage: 0.1,
}

function normalize(value: number, min: number, max: number, invert = false) {
  if (max === min) return 0
  const normalized = (value - min) / (max - min)
  return invert ? 1 - normalized : normalized
}

function rankHosts(hosts: ExplorerHost[] | undefined) {
  if (!hosts) return []

  const ranges = {
    age: {
      min: Math.min(...hosts.map((h) => new Date(h.knownSince).getTime())),
      max: Math.max(...hosts.map((h) => new Date(h.knownSince).getTime())),
    },
    uptime: { min: 0, max: 100 },
    downloadPrice: {
      min: Math.min(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.egressPrice)
            : Number(h.settings.downloadbandwidthprice),
        ),
      ),
      max: Math.max(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.egressPrice)
            : Number(h.settings.downloadbandwidthprice),
        ),
      ),
    },
    uploadPrice: {
      min: Math.min(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.ingressPrice)
            : Number(h.settings.uploadbandwidthprice),
        ),
      ),
      max: Math.max(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.ingressPrice)
            : Number(h.settings.uploadbandwidthprice),
        ),
      ),
    },
    storagePrice: {
      min: Math.min(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.storagePrice)
            : Number(h.settings.storageprice),
        ),
      ),
      max: Math.max(
        ...hosts.map((h) =>
          h.v2
            ? Number(h.v2Settings.prices.storagePrice)
            : Number(h.settings.storageprice),
        ),
      ),
    },
    usedStorage: {
      min: Math.min(
        ...hosts.map((h) => {
          return h.v2
            ? sectorsToBytes(h.v2Settings.totalStorage)
                .minus(sectorsToBytes(h.v2Settings.remainingStorage))
                .toNumber()
            : sectorsToBytes(h.settings.totalstorage)
                .minus(sectorsToBytes(h.settings.remainingstorage))
                .toNumber()
        }),
      ),
      max: Math.max(
        ...hosts.map((h) => {
          return h.v2
            ? sectorsToBytes(h.v2Settings.totalStorage)
                .minus(sectorsToBytes(h.v2Settings.remainingStorage))
                .toNumber()
            : sectorsToBytes(h.settings.totalstorage)
                .minus(sectorsToBytes(h.settings.remainingstorage))
                .toNumber()
        }),
      ),
    },
  }

  return hosts
    .map((host) => {
      const ageScore = normalize(
        new Date(host.knownSince).getTime(),
        ranges.age.min,
        ranges.age.max,
        true,
      )

      const uptimePct =
        host.totalScans === 0
          ? 0
          : (host.successfulInteractions / host.totalScans) * 100
      const uptimeConfidence = Math.min(1, host.totalScans / 10)

      const downloadPrice = host.v2
        ? Number(host.v2Settings.prices.egressPrice)
        : Number(host.settings.downloadbandwidthprice)

      const uploadPrice = host.v2
        ? Number(host.v2Settings.prices.ingressPrice)
        : Number(host.settings.uploadbandwidthprice)

      const storagePrice = host.v2
        ? Number(host.v2Settings.prices.storagePrice)
        : Number(host.settings.storageprice)

      const usedStorage = host.v2
        ? sectorsToBytes(host.v2Settings.totalStorage)
            .minus(sectorsToBytes(host.v2Settings.remainingStorage))
            .toNumber()
        : sectorsToBytes(host.settings.totalstorage)
            .minus(sectorsToBytes(host.settings.remainingstorage))
            .toNumber()

      const score =
        weights.age * ageScore +
        weights.uptime *
          uptimeConfidence *
          normalize(uptimePct, ranges.uptime.min, ranges.uptime.max) +
        weights.downloadPrice *
          normalize(
            downloadPrice,
            ranges.downloadPrice.min,
            ranges.downloadPrice.max,
            true,
          ) +
        weights.uploadPrice *
          normalize(
            uploadPrice,
            ranges.uploadPrice.min,
            ranges.uploadPrice.max,
            true,
          ) +
        weights.storagePrice *
          normalize(
            storagePrice,
            ranges.storagePrice.min,
            ranges.storagePrice.max,
            true,
          ) +
        weights.usedStorage *
          normalize(usedStorage, ranges.usedStorage.min, ranges.usedStorage.max)

      return { host, score }
    })
    .sort((a, b) => b.score - a.score)
}

export async function getTopHosts(exploredAddress: string) {
  const explored = await getExplored(exploredAddress)
  const [hosts, hostsError] = await to(
    explored.hostsList({
      params: { sortBy: 'date_created', dir: 'asc', limit: 500 },
      data: { online: true, acceptContracts: true },
    }),
  )
  if (hostsError)
    throw new Error(
      'Error from getTopHosts /hosts request: ' + hostsError.message,
    )
  if (!hosts) throw new Error('No hosts found from getTopHosts /hosts request')

  const rankedHosts = rankHosts(hosts)
    .slice(0, 5) // Top 5
    .map((r) => r.host)

  // const customHost: ExplorerHost = {
  //   v2: true,
  //   publicKey: 'ed25519:4074d176be9fe4d4a1ab46abf6102651ac39166eeb93061c09536b488fe49080',
  //   v2NetAddresses: [
  //     { protocol: 'siamux', address: 'bright.tutemwesi.com:9984' },
  //     {
  //       protocol: 'quic',
  //       address: '81qd2tlujvid98db8qlvc416a6m3i5jete9gc709adlkh3v4i200.sia.host:9984'
  //     }
  //   ],
  //   location: { countryCode: 'GB', latitude: 51.4964, longitude: -0.1224 },
  //   knownSince: '2026-02-01T11:41:55Z',
  //   lastScan: '2026-02-27T08:02:34Z',
  //   lastScanSuccessful: true,
  //   lastAnnouncement: '2025-06-08T17:55:52Z',
  //   totalScans: 1901,
  //   successfulInteractions: 1901,
  //   failedInteractions: 0,
  //   v2Settings: {
  //       protocolVersion: 'v5.0.1',
  //       release: 'hostd v2.4.1',
  //       walletAddress: 'ec00987a99baeebc6f017eb2d6647ea8df5e33d20a8ba29b18f48fed54b1d2fda967ecdd2731',
  //       acceptingContracts: true,
  //       maxCollateral: '600000000000000000000000000',
  //       maxContractDuration: 25920,
  //       remainingStorage: 1349642,//sector=4Mb
  //       totalStorage: 1549696,
  //       validity:86400,
  //       prices: {
  //         contractPrice: '200000000000000000000000',
  //         collateral: '46296296296',
  //         storagePrice: '23148148148',
  //         ingressPrice: '10000000000000',
  //         egressPrice: '100000000000000',
  //         freeSectorPrice: '3814697265625000000',
  //         tipHeight: 564279,
  //         validUntil: '2026-02-27T08:32:34Z',
  //         signature: 'ec2642e821bc7ca7492d1467696d7600741aa9fbfc9a5f3c07a8a0b0b571c648d10b4ca2cb510c9dc09c7d4cf2eee3da5e59bf3c03c1f9b95df029874b29e802'
  //       }
  //     }
  // }
  // rankedHosts.push(customHost);

  if (!rankedHosts.length)
   throw new Error('No ranked hosts returned from rankHosts ')
  //console.log(rankedHosts);
  return rankedHosts
}
